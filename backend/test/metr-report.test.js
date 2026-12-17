import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  reportSlug, findReportPaths, findChartRefs, extractCombinedHorizons, REPORT_CHART,
} from '../src/domain/metr-report.js';
import { fetchMetrReport, KNOWN_REPORT, MAX_CHART_FETCHES } from '../src/adapters/metr-report-source.js';
import { fetchMetrSource, createMetrAdapter } from '../src/adapters/metr-adapter.js';
import { createMetrCapabilitiesAdapter } from '../src/adapters/capabilities/metr-capabilities-adapter.js';
import { normalizeMetrTimeHorizon } from '../src/domain/anchors.js';
import { indicatorBounds } from '../src/domain/uncertainty.js';
import { buildSnapshot } from '../src/domain/snapshot-builder.js';
import {
  panel2Doc, modelRow, postHtml, stubFetchers, RESEARCH_HTML, POST_PATH, PANEL2_REF, SERIES,
} from './metr-report-fixtures.js';

const NOW = new Date('2026-12-17T12:00:00Z');
const noMirror = async () => ({ horizons: [], errors: [] });
// with the mirror empty the legacy path would reach for GitHub: make that impossible in tests
const offline = async () => { throw new Error('offline'); };

// ── parsers ──────────────────────────────────────────────────────────────

test('findReportPaths: capability-update posts only, newest first', () => {
  const paths = findReportPaths(RESEARCH_HTML);
  assert.deepEqual(paths.map((p) => p.path), [
    '/blog/2026-11-20-q4-2026-capability-update/',
    '/blog/2026-08-20-q3-2026-capability-update/',
  ]);
  assert.equal(paths[0].date, '2026-11-20');
  assert.deepEqual(findReportPaths('<a href="/blog/2026-01-01-nothing-here/">'), []);
});

test('reportSlug / findChartRefs: only this post\'s figure files, in page order, de-duplicated', () => {
  assert.equal(reportSlug(POST_PATH), 'q4-2026-capability-update');
  const refs = findChartRefs(postHtml(), 'q4-2026-capability-update');
  assert.equal(refs.length, 4, 'each file is linked twice in the page but listed once');
  assert.equal(refs[2], PANEL2_REF);
  assert.ok(!refs.some((r) => r.includes('some-other-post')));
  assert.deepEqual(findChartRefs(postHtml(), null), []);
});

test('extractCombinedHorizons reads METR\'s real numbers: frontier, intervals, doubling, task limit', () => {
  const x = extractCombinedHorizons(panel2Doc(), { now: NOW });
  assert.deepEqual(x.errors, []);
  assert.equal(x.models.length, 15);
  const astra = x.models.find((m) => m.alias === 'GPT-6 Astra');
  assert.equal(astra.p50Minutes, 2416.33);
  assert.equal(astra.ciLow, 791.513);
  assert.equal(astra.ciHigh, 158701);
  assert.equal(x.trend.months, 3.61275);
  assert.equal(x.trend.ciLowMonths, 2.08267);
  assert.equal(x.trend.ciHighMonths, 4.93514);
  assert.equal(x.taskLimitMinutes, 12000);
  assert.equal(x.throughModel, 'Claude Opus 5.5');
  assert.equal(x.throughDate, '2026-09-22');
});

test('GUARD: a file that is not panel2 is refused, not guessed at', () => {
  const x = extractCombinedHorizons(panel2Doc({ chart: 'headline/panel1' }), { now: NOW });
  assert.equal(x.models.length, 0);
  assert.ok(x.errors[0].includes(REPORT_CHART));
});

test('GUARD: a collapsed table (fewer than 8 usable models) is refused', () => {
  const rows = panel2Doc().panels[0].tables[0].rows.slice(0, 5);
  const x = extractCombinedHorizons(panel2Doc({ rows }), { now: NOW });
  assert.equal(x.models.length, 0);
  assert.ok(x.errors.some((e) => e.includes('only 5 usable')));
});

test('GUARD: malformed rows are skipped and named; an interval that misses its own estimate is dropped, the model kept', () => {
  const rows = panel2Doc().panels[0].tables[0].rows.map((r) => ({ ...r }));
  rows[3].horizon_minutes = -5; // Opus 4.5 → malformed
  rows[13].horizon_minutes_low_95 = 5000; // Astra's low bound above its estimate
  const x = extractCombinedHorizons(panel2Doc({ rows }), { now: NOW });
  assert.equal(x.models.length, 14);
  assert.ok(x.errors.some((e) => e.includes('malformed') && e.includes('Claude Opus 4.5')));
  const astra = x.models.find((m) => m.alias === 'GPT-6 Astra');
  assert.equal(astra.p50Minutes, 2416.33);
  assert.equal(astra.ciLow, null);
  assert.equal(astra.ciHigh, null);
});

test('GUARD: an implausible doubling time is not used; the models still are', () => {
  const x = extractCombinedHorizons(panel2Doc({ trend: { series: SERIES, doubling_months: 90 } }), { now: NOW });
  assert.equal(x.trend, null);
  assert.equal(x.models.length, 15);
  assert.ok(x.errors.some((e) => e.includes('doubling time')));
});

test('GUARD: a release date in the future refuses the whole report', () => {
  const rows = [...panel2Doc().panels[0].tables[0].rows, modelRow(['Future Model', '2027-06-01', true, 9000, 4000, 20000, 5000, 15000])];
  const x = extractCombinedHorizons(panel2Doc({ rows }), { now: NOW });
  assert.equal(x.models.length, 0);
  assert.ok(x.errors.some((e) => e.includes('future')));
});

// ── fetching ─────────────────────────────────────────────────────────────

test('fetchMetrReport finds the newest post, walks its figure files and stops at panel2', async () => {
  const f = stubFetchers({ posts: { [POST_PATH]: postHtml() }, jsonFor: { [PANEL2_REF]: panel2Doc() } });
  const { report, errors } = await fetchMetrReport({ getText: f.getText, getJson: f.getJson, now: NOW });
  assert.deepEqual(errors, []);
  assert.equal(report.reportDate, '2026-11-20');
  assert.equal(report.postUrl, `https://metr.org${POST_PATH}`);
  assert.equal(report.chartUrl, `https://metr.org${PANEL2_REF}`);
  assert.equal(report.models.length, 15);
  assert.equal(report.trend.months, 3.61275);
  // research page, post page, then only the three files up to and including panel2 — not the fourth
  assert.equal(f.log.filter((u) => u.endsWith('.json')).length, 3);
  assert.ok(!f.log.some((u) => u.includes('33944de0e3ca08e7')));
});

test('one unreadable figure file does not hide the chart behind it', async () => {
  const f = stubFetchers({
    posts: { [POST_PATH]: postHtml() },
    jsonFor: { '/assets/images/q4-2026-capability-update/e6c81d87071da1c5.json': null, [PANEL2_REF]: panel2Doc() },
  });
  const { report } = await fetchMetrReport({ getText: f.getText, getJson: f.getJson, now: NOW });
  assert.equal(report.models.length, 15);
});

test('REGRESSION: when the research page cannot be read, the known report is used — and the error line says a newer one may exist', async () => {
  const f = stubFetchers({ research: null, posts: { [KNOWN_REPORT.path]: postHtml() }, jsonFor: { [PANEL2_REF]: panel2Doc() } });
  const { report, errors } = await fetchMetrReport({ getText: f.getText, getJson: f.getJson, now: NOW });
  assert.equal(report.reportDate, KNOWN_REPORT.date);
  assert.ok(errors.some((e) => e.includes('could not read /research/')));
  assert.ok(errors.some((e) => e.includes('newer one may exist')));
});

test('a newest post without the chart falls back to the one before it, and says so', async () => {
  const older = '/blog/2026-08-20-q3-2026-capability-update/';
  const olderRef = '/assets/images/q3-2026-capability-update/aaaaaaaa11111111.json';
  const f = stubFetchers({
    posts: {
      [POST_PATH]: postHtml(['/assets/images/q4-2026-capability-update/e6c81d87071da1c5.json']),
      [older]: postHtml([olderRef]).replace(/some-other-post/g, 'q3-2026-capability-update'),
    },
    jsonFor: { [olderRef]: panel2Doc() },
  });
  const { report, errors } = await fetchMetrReport({ getText: f.getText, getJson: f.getJson, now: NOW });
  assert.equal(report.reportDate, '2026-08-20');
  assert.ok(errors.some((e) => e.includes('not found') && e.includes(POST_PATH)), errors.join('|'));
});

test('no chart anywhere → no report, with a countable error (the pipeline then carries the last reading forward)', async () => {
  const refs = Array.from({ length: MAX_CHART_FETCHES + 5 }, (_, i) => `/assets/images/q4-2026-capability-update/${String(i).padStart(8, '0')}.json`);
  const f = stubFetchers({ posts: { [POST_PATH]: postHtml(refs), '/blog/2026-08-20-q3-2026-capability-update/': null } });
  const { report, errors } = await fetchMetrReport({ getText: f.getText, getJson: f.getJson, now: NOW });
  assert.equal(report, null);
  assert.ok(errors.some((e) => e.includes('not found')));
  assert.equal(f.log.filter((u) => u.endsWith('.json')).length, MAX_CHART_FETCHES, 'the walk is capped');
});

// ── the spliced source ───────────────────────────────────────────────────

const reportOk = async () => {
  const f = stubFetchers({ posts: { [POST_PATH]: postHtml() }, jsonFor: { [PANEL2_REF]: panel2Doc() } });
  return fetchMetrReport({ getText: f.getText, getJson: f.getJson, now: NOW });
};
// Old-suite models as the Epoch mirror presents them (extractMetrHorizons shape)
const oldMirror = async () => ({
  horizons: [
    { alias: 'GPT-4 (Mar 2023)', p50Minutes: 4.0, releaseDate: '2023-03-14', ciLow: 2, ciHigh: 8, p80Minutes: 1 },
    { alias: 'GPT-4 Turbo (Jan 2024)', p50Minutes: 5.4, releaseDate: '2024-01-25', ciLow: 3, ciHigh: 9, p80Minutes: 1.2 },
    { alias: 'GPT-4o (May 2024)', p50Minutes: 7.0, releaseDate: '2024-05-13', ciLow: 4, ciHigh: 12, p80Minutes: 1.5 },
    { alias: 'Claude Mythos Preview (Early)', p50Minutes: 1044.8, releaseDate: '2026-04-07', ciLow: 509, ciHigh: 3304, p80Minutes: 186 },
  ],
  errors: [],
});

test('splice: old suites up to the report\'s first model, then METR\'s combined suite; the old Mythos reading does not survive', async () => {
  const src = await fetchMetrSource({ getHorizons: oldMirror, getReport: reportOk });
  assert.ok(src.report);
  assert.equal(src.report.seamDate, '2024-05-13');
  const names = src.models.map((m) => m.alias);
  assert.ok(names.includes('GPT-4 (Mar 2023)') && names.includes('GPT-4 Turbo (Jan 2024)'));
  assert.ok(!names.includes('GPT-4o (May 2024)'), 'the old GPT-4o is replaced by the report\'s');
  assert.ok(!names.includes('Claude Mythos Preview (Early)'), 'old-suite readings after the seam are not mixed in');
  const last = src.series[src.series.length - 1];
  assert.equal(last.alias, 'GPT-6 Astra');
  assert.equal(last.value, 2416.33);
  // continuity at the seam: first report point sits right on the old series
  const gpt4o = src.series.find((p) => p.alias === 'GPT-4o');
  assert.ok(gpt4o.value > 5.4 && gpt4o.value < 8);
  assert.ok(src.series.every((p, i, a) => i === 0 || p.value > a[i - 1].value), 'still a record-setting series');
  assert.match(src.suite, /TH1\.1 \+ TH2/);
});

test('splice: report unavailable → old sources only, no `report`, error carried', async () => {
  const src = await fetchMetrSource({
    getHorizons: oldMirror,
    getReport: async () => ({ report: null, errors: ['metr: boom'] }),
  });
  assert.equal(src.report, undefined);
  assert.ok(src.errors.includes('metr: boom'));
  assert.equal(src.series[src.series.length - 1].alias, 'Claude Mythos Preview (Early)');
});

test('splice: the report fetcher throwing is contained', async () => {
  const src = await fetchMetrSource({ getHorizons: oldMirror, getReport: async () => { throw new Error('kaput'); } });
  assert.equal(src.report, undefined);
  assert.ok(src.errors.some((e) => e.includes('kaput')));
});

test('splice: with the mirror down, the report alone still gives a series (it starts at GPT-4o)', async () => {
  const src = await fetchMetrSource({ getText: offline, getHorizons: noMirror, getReport: reportOk });
  assert.ok(src.report);
  assert.equal(src.series[0].alias, 'GPT-4o');
  assert.equal(src.series[src.series.length - 1].alias, 'GPT-6 Astra');
});

// ── the scored indicator ─────────────────────────────────────────────────

test('adapter: GPT-6 Astra at 2,416 min, dated by the report, provisional, with METR\'s doubling time and interval', async () => {
  const adapter = createMetrAdapter({ fetchSource: () => fetchMetrSource({ getHorizons: oldMirror, getReport: reportOk }) });
  const res = await adapter.fetch();
  const m = res.indicators.metrTimeHorizon;
  assert.equal(m.raw.p50Minutes, 2416.33);
  assert.equal(m.raw.frontierModel, 'GPT-6 Astra');
  assert.equal(m.raw.modelDate, '2026-09-03');
  assert.equal(m.asOf, '2026-11-20', 'dated by the report so freshness ages it honestly');
  assert.equal(m.confidence, 'provisional');
  assert.equal(m.raw.ciLowMinutes, 791.513);
  assert.equal(m.raw.ciHighMinutes, 158701);
  assert.equal(m.raw.ciLevel, 0.95);
  assert.equal(m.raw.suiteCeilingMinutes, 12000);
  assert.equal(m.raw.aboveSuiteCeiling, false);
  assert.deepEqual(m.raw.measuredThrough, { model: 'Claude Opus 5.5', date: '2026-09-22' });
  assert.equal(m.raw.doubling.months, 3.61275);
  assert.equal(m.raw.doubling.source, 'METR');
  assert.equal(m.raw.seamDate, '2024-05-13');
  assert.match(m.source, /METR capability update, Nov 2026/);
  assert.deepEqual(res.errors, []);
});

test('adapter: a horizon beyond the longest task in the suite is flagged', async () => {
  const rows = [...panel2Doc().panels[0].tables[0].rows, modelRow(['Beyond', '2026-10-01', true, 15000, 5000, 40000, 8000, 30000])];
  const adapter = createMetrAdapter({
    fetchSource: () => fetchMetrSource({ getText: offline, getHorizons: noMirror, getReport: async () => {
      const f = stubFetchers({ posts: { [POST_PATH]: postHtml() }, jsonFor: { [PANEL2_REF]: panel2Doc({ rows }) } });
      return fetchMetrReport({ getText: f.getText, getJson: f.getJson, now: NOW });
    } }),
  });
  const m = (await adapter.fetch()).indicators.metrTimeHorizon;
  assert.equal(m.raw.p50Minutes, 15000);
  assert.equal(m.raw.aboveSuiteCeiling, true);
});

test('REGRESSION: without METR\'s report the frozen old suites are NOT scored — the indicator is withheld so the last reading is carried forward', async () => {
  const adapter = createMetrAdapter({ fetchSource: () => fetchMetrSource({ getHorizons: oldMirror, getReport: async () => ({ report: null, errors: ['metr: down'] }) }) });
  const res = await adapter.fetch();
  assert.deepEqual(res.indicators, {});
  assert.ok(res.errors.some((e) => e.includes('report unavailable')));
});

test('scoring: same anchors, new reading — 2,416 min scores 87.9 (was 80.9 at 1,045 min); the 95% interval spans 78.6 to the 100 clamp', () => {
  assert.ok(Math.abs(normalizeMetrTimeHorizon(2416.33) - 87.9) < 0.1);
  assert.ok(Math.abs(normalizeMetrTimeHorizon(1044.8) - 80.9) < 0.1);
  const b = indicatorBounds('metrTimeHorizon', {
    value: normalizeMetrTimeHorizon(2416.33), raw: { ciLowMinutes: 791.513, ciHighMinutes: 158701 },
  });
  assert.ok(Math.abs(b.lo - 78.6) < 0.1);
  assert.equal(b.hi, 100);
});

// ── the snapshot and the Watch ───────────────────────────────────────────

test('snapshot: trajectory carries METR\'s published doubling time and the seam; old fit stays as fallback', async () => {
  const adapter = createMetrAdapter({ fetchSource: () => fetchMetrSource({ getHorizons: oldMirror, getReport: reportOk }) });
  const res = await adapter.fetch();
  const snap = buildSnapshot({ results: { metr: res }, now: NOW });
  assert.equal(snap.trajectory.metrDoubling.months, 3.61275);
  assert.equal(snap.trajectory.suiteSeam, '2024-05-13');
  assert.ok(Number.isFinite(snap.trajectory.metrDoublingDaysSince2023));
  assert.equal(snap.indicators.metrTimeHorizon.confidence, 'provisional');
  assert.equal(snap.indicators.metrTimeHorizon.freshness.status, 'fresh');
});

test('snapshot: a carried reading from before this change simply has no published doubling (page falls back)', () => {
  const snap = buildSnapshot({
    results: {},
    carried: {
      errors: [],
      indicators: {
        metrTimeHorizon: {
          value: null, raw: { p50Minutes: 1044.8, frontierSeries: [{ date: '2025-01-01', value: 40, alias: 'a' }, { date: '2026-04-07', value: 1044.8, alias: 'b' }] },
          asOf: '2026-04-07', source: 's', confidence: 'provisional', carriedForward: true,
        },
      },
    },
    now: NOW,
  });
  assert.equal(snap.trajectory.metrDoubling, null);
  assert.equal(snap.trajectory.suiteSeam, null);
});

test('capabilities Watch: METR observations cite the report, at medium confidence, with no 80% reading', async () => {
  const adapter = createMetrCapabilitiesAdapter(() => fetchMetrSource({ getHorizons: oldMirror, getReport: reportOk }));
  const { candidates } = await adapter.fetch();
  assert.equal(candidates.length, 1);
  const o = candidates[0];
  assert.equal(o.metric, 'metr_task_horizon_50pct');
  assert.equal(o.model, 'GPT-6 Astra');
  assert.equal(o.value, 2416.33);
  assert.equal(o.confidence, 'medium');
  assert.equal(o.sourceName, 'METR capability update');
  assert.equal(o.sourceUrl, `https://metr.org${POST_PATH}`);
  assert.match(o.notes, /no 80% reading/);
});
