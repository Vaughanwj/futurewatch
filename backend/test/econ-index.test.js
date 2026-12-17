import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseBreadth, releaseCandidates, exposureReleases, employmentWeightedDepth, SOC_GROUPS, MIN_OCCUPATIONS,
  HF_TREE_URL, BLS_WEIGHTS_URL, RELEASE_INDEX_URL, exposureUrl, releasePageUrl,
} from '../src/domain/econ-index.js';
import { createEconIndexAdapter } from '../src/adapters/econ-index-adapter.js';
import { createPipeline } from '../src/app.js';
import { assessFreshness } from '../src/domain/freshness.js';

const NOW = new Date('2026-12-20T12:00:00Z');

// ── fixtures ────────────────────────────────────────────────────────────────
const page = ({ sentence, date = '2026-12-15T00:00:00.000Z' } = {}) =>
  `<html><head><script type="application/ld+json">{"@type":"Article","datePublished":"${date}"}</script></head><body><main>
   <p>Other prose, 7% of things.</p>
   <p>${sentence ?? 'We measure the share of occupations in which <b>at least 25% of tasks</b> have appeared in Chat and Cowork conversations at any point since April 2024. That share more than doubled, from 4.6% in April 2024 to 10.5% in October 2026 (Figure 2). Counting only the tasks seen in a given month, it rose from 4.6% to 7.7%.'}</p>
   </main></body></html>`;

// 22 SOC groups × 30 occupations each; group g has exposure g/100 ⇒ easy to check by hand
const CODES = Object.values(SOC_GROUPS);
const exposureCsv = (scale = 1) =>
  'occ_code,title,observed_exposure\n' +
  CODES.flatMap((g) => Array.from({ length: 30 }, (_, i) => `${g}-${String(1000 + i)},Job ${g}-${i},${((Number(g) / 100) * scale).toFixed(4)}`)).join('\n');
const blsCsv = (drop = []) =>
  'SOC or O*NET-SOC 2019 Title,bls_distribution\n' +
  Object.entries(SOC_GROUPS).filter(([, c]) => !drop.includes(c)).map(([t, c]) => `"${t}${Number(c) % 2 ? ' Occupations' : ''}",${Number(c)}`).join('\n');
const treeJson = (names = ['2026_03', '2026_12']) => JSON.stringify(names.map((n) => ({ type: 'directory', path: `labor_market_impacts/${n}` })).concat([{ type: 'file', path: 'labor_market_impacts/README.md' }]));
// weights = group code number, exposure = code/100 ⇒ depth = Σ c·(c/100) / Σ c
const EXPECTED_DEPTH = CODES.reduce((s, c) => s + Number(c) * (Number(c) / 100), 0) / CODES.reduce((s, c) => s + Number(c), 0);

function responder(routes) {
  return async (url) => {
    const r = routes[url];
    if (r === undefined || r === 404) { const e = new Error('Request failed with status code 404'); e.response = { status: 404 }; throw e; }
    if (r instanceof Error) throw r;
    return r;
  };
}
const goodRoutes = (over = {}) => ({
  [HF_TREE_URL]: treeJson(),
  [BLS_WEIGHTS_URL]: blsCsv(),
  [exposureUrl('2026_12')]: exposureCsv(),
  [exposureUrl('2026_03')]: exposureCsv(0.9),
  [RELEASE_INDEX_URL]: '<a href="/research/economic-index-data-release-december-2026">x</a>',
  [releasePageUrl('economic-index-data-release-december-2026')]: page(),
  ...over,
});

// ── breadth ─────────────────────────────────────────────────────────────────
test('parseBreadth reads the cumulative ≥25% share, its data month and the publish date', () => {
  const b = parseBreadth(page());
  assert.deepEqual([b.breadth, b.month, b.publishedAt, b.errors], [0.105, '2026-10', '2026-12-15', []]);
});

test('parseBreadth takes the cumulative figure, not the later "counting only the tasks seen in a given month" one', () => {
  assert.equal(parseBreadth(page()).breadth, 0.105); // not 0.077
});

test('parseBreadth refuses a page whose sentence moved, lost its figure, or holds an impossible one', () => {
  assert.match(parseBreadth('<p>Nothing relevant</p>').errors[0], /sentence is not on the release page/);
  assert.match(parseBreadth(page({ sentence: 'at least 25% of tasks were covered by Cowork.' })).errors[0], /not its “to X% in/);
  assert.match(parseBreadth(page({ sentence: 'at least 25% of tasks … from 4.6% in April 2024 to 95% in October 2026' })).errors[0], /outside the plausible/);
  assert.equal(parseBreadth('').breadth, null);
});

test('releaseCandidates: newest first, listed releases plus the last few predictable months, no future months', () => {
  const idx = 'href="/research/economic-index-data-release-december-2026" href="/research/economic-index-data-release-march-2027" href="/research/economic-index-data-release-june-2026"';
  const c = releaseCandidates(idx, NOW);
  assert.equal(c[0], 'economic-index-data-release-december-2026');
  assert.ok(!c.some((s) => s.includes('march-2027')), 'a future-dated link is ignored');
  assert.deepEqual(c.slice(0, 3), ['economic-index-data-release-december-2026', 'economic-index-data-release-november-2026', 'economic-index-data-release-october-2026']);
  assert.ok(c.includes('economic-index-data-release-june-2026'));
  assert.equal(releaseCandidates('', new Date('2027-01-05T00:00:00Z'))[0], 'economic-index-data-release-january-2027', 'works with an unreadable index (year rollover)');
});

// ── depth ───────────────────────────────────────────────────────────────────
test('exposureReleases lists only labor_market_impacts/<yyyy_mm> directories, newest first', () => {
  assert.deepEqual(exposureReleases(JSON.parse(treeJson(['2026_03', '2026_12', '2026_06']))), ['2026_12', '2026_06', '2026_03']);
  assert.deepEqual(exposureReleases(null), []);
});

test('employmentWeightedDepth averages within SOC groups, then weights groups by employment', () => {
  const { depth, occupations, errors } = employmentWeightedDepth(
    exposureCsv().split('\n').slice(1).map((l) => { const [occ_code, title, observed_exposure] = l.split(','); return { occ_code, title, observed_exposure }; }),
    blsCsv().split('\n').slice(1).map((l) => { const i = l.lastIndexOf(','); return { 'SOC or O*NET-SOC 2019 Title': l.slice(1, i - 1), bls_distribution: l.slice(i + 1) }; }),
  );
  assert.deepEqual(errors, []);
  assert.equal(occupations, 660);
  assert.ok(Math.abs(depth - EXPECTED_DEPTH) < 1e-4, `${depth} vs ${EXPECTED_DEPTH}`);
});

test('employmentWeightedDepth refuses too few occupations or an incomplete set of employment weights', () => {
  const bls = blsCsv().split('\n').slice(1).map((l) => { const i = l.lastIndexOf(','); return { 'SOC or O*NET-SOC 2019 Title': l.slice(1, i - 1), bls_distribution: l.slice(i + 1) }; });
  assert.match(employmentWeightedDepth([{ occ_code: '11-1011', observed_exposure: '0.1' }], bls).errors[0], new RegExp(`need ${MIN_OCCUPATIONS}`));
  const rows = Array.from({ length: 700 }, (_, i) => ({ occ_code: `${CODES[i % 22]}-1000`, observed_exposure: '0.1' }));
  assert.match(employmentWeightedDepth(rows, bls.slice(1)).errors[0], /21 of 22/);
  assert.match(employmentWeightedDepth(rows.map((r) => ({ ...r, observed_exposure: '9' })), bls).errors[0], /usable occupations/);
});

// ── adapter ─────────────────────────────────────────────────────────────────
test('adapter: a normal run yields one reading dated by the release page, with its provenance', async () => {
  const r = await createEconIndexAdapter({ getText: responder(goodRoutes()), now: () => NOW }).fetch();
  assert.deepEqual(r.errors, []);
  const i = r.indicators.anthropicEconIndex;
  assert.equal(i.raw.breadth, 0.105);
  assert.ok(Math.abs(i.raw.depth - Math.round(EXPECTED_DEPTH * 1e4) / 1e4) < 1e-9);
  assert.deepEqual([i.raw.breadthMonth, i.raw.depthRelease, i.asOf, i.confidence], ['2026-10', '2026_12', '2026-12-15', 'provisional']);
});

test('adapter: months with no release page yet (404) are skipped; the latest real one is used', async () => {
  const r = await createEconIndexAdapter({ getText: responder(goodRoutes({ [RELEASE_INDEX_URL]: '' })), now: () => new Date('2027-02-10T00:00:00Z') }).fetch();
  // the research index is unreadable and January/February have no page: the predictable slugs find December
  assert.equal(r.indicators.anthropicEconIndex.raw.releasePage, 'economic-index-data-release-december-2026');
});

test('adapter: a newer page that lacks the sentence falls back to the previous release, and ages honestly', async () => {
  const routes = goodRoutes({
    [RELEASE_INDEX_URL]: '<a href="/research/economic-index-data-release-january-2027">x</a>',
    [releasePageUrl('economic-index-data-release-january-2027')]: page({ sentence: 'A new layout with no such sentence.', date: '2027-01-15T00:00:00.000Z' }),
  });
  const r = await createEconIndexAdapter({ getText: responder(routes), now: () => new Date('2027-01-20T00:00:00Z') }).fetch();
  assert.equal(r.indicators.anthropicEconIndex.raw.releasePage, 'economic-index-data-release-december-2026');
  assert.equal(r.indicators.anthropicEconIndex.asOf, '2026-12-15');
  assert.deepEqual(r.errors, [], 'a fallback that still yields a whole reading is not an error; its age is the signal');
});

test('adapter: if either half fails there is NO indicator (so the manual entry stands), and the errors say which', async () => {
  const noDepth = await createEconIndexAdapter({ getText: responder(goodRoutes({ [HF_TREE_URL]: new Error('boom') })), now: () => NOW }).fetch();
  assert.deepEqual(noDepth.indicators, {});
  assert.match(noDepth.errors.join(' | '), /Hugging Face releases: boom/);
  const noBreadth = await createEconIndexAdapter({ getText: responder(goodRoutes({ [releasePageUrl('economic-index-data-release-december-2026')]: page({ sentence: 'moved' }) })), now: () => NOW }).fetch();
  assert.deepEqual(noBreadth.indicators, {});
  assert.match(noBreadth.errors.join(' | '), /25% of tasks/);
  const nothing = await createEconIndexAdapter({ getText: responder({}), now: () => NOW }).fetch();
  assert.deepEqual(nothing.indicators, {});
  assert.ok(nothing.errors.length >= 1);
});

test('adapter: a newest exposure release that cannot be read falls back to the one before it', async () => {
  const r = await createEconIndexAdapter({ getText: responder(goodRoutes({ [exposureUrl('2026_12')]: 404 })), now: () => NOW }).fetch();
  assert.equal(r.indicators.anthropicEconIndex.raw.depthRelease, '2026_03');
});

// ── pipeline: the manual entry is the fallback ──────────────────────────────
const manualEntry = { value: null, raw: { breadth: 0.105, depth: 0.11 }, asOf: '2026-12-15', reviewBy: '2027-03-15', source: 'manual', confidence: 'provisional' };
const fake = (indicators, errors = []) => ({ fetch: async () => ({ indicators, fetchMs: 1, errors }) });
const run = (econ) => createPipeline({ adapters: { manual: fake({ anthropicEconIndex: manualEntry }), econ }, now: () => NOW }).run(null);

test('pipeline: the automated reading overrides the manual entry; its failure leaves the manual one and reports the error', async () => {
  const auto = { value: null, raw: { breadth: 0.2, depth: 0.2 }, asOf: '2027-01-15', source: 'auto', confidence: 'provisional' };
  const won = await run(fake({ anthropicEconIndex: auto }));
  assert.equal(won.indicators.anthropicEconIndex.source, 'auto');
  assert.equal(won.indicators.anthropicEconIndex.value, 20);
  const fell = await run(fake({}, ['econ-index: boom']));
  assert.equal(fell.indicators.anthropicEconIndex.source, 'manual');
  assert.ok(fell.errors.includes('econ-index: boom'));
  assert.equal(fell.sourceHealth.find((s) => s.source === 'econ').ok, false);
});

test('freshness: an automated econ reading goes stale 75 days after its release date', () => {
  assert.equal(assessFreshness({ slug: 'anthropicEconIndex', asOf: '2026-12-15', now: new Date('2027-02-20') }).status, 'fresh');
  assert.notEqual(assessFreshness({ slug: 'anthropicEconIndex', asOf: '2026-12-15', now: new Date('2027-04-15') }).status, 'fresh');
});

test('entry point: `econ` is listed after `manual`, because a later adapter wins and the manual entry must be the fallback', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  const list = src.match(/adapters:\s*\{([^}]*)\}/)[1];
  assert.ok(list.indexOf('manual:') >= 0 && list.indexOf('econ:') > list.indexOf('manual:'), list);
});
