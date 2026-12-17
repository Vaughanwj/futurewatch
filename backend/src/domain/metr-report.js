/**
 * METR quarterly capability report — pure parsers; no I/O.
 *
 * Why this exists: METR stopped updating its Time Horizon 1.1 page on
 * 8 Sep 2026 ("This page is no longer actively updated") because models had
 * saturated that suite. It did not stop measuring: its 20 Nov 2026 capability
 * update re-measures 15 frontier models on TH1.1 and a new, harder suite (TH2)
 * pooled together, and publishes the figure data as JSON files next to the post.
 *
 * Chart `headline/panel2` of that post carries what the meter needs:
 *   - per-model 50% time horizons with 80% and 95% intervals,
 *   - METR's own frontier doubling time (with its 95% interval),
 *   - the longest task in each suite.
 *
 * Every extractor returns `errors` and refuses (empty result) rather than
 * guessing when the file stops looking like this chart.
 */

export const REPORT_CHART = 'headline/panel2';
export const REPORT_SERIES = 'TH1.1 and TH2';

const DAY_MS = 86400000;
const isoDay = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const num = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** "/blog/2026-11-20-q4-2026-capability-update/" → "q4-2026-capability-update" (the assets folder). */
export function reportSlug(postPath) {
  const m = String(postPath).match(/\/blog\/\d{4}-\d{2}-\d{2}-([a-z0-9-]+)\/?$/);
  return m ? m[1] : null;
}

/**
 * Capability-update posts linked from a METR page, newest first.
 * @param {string} html
 * @returns {Array<{path:string, date:string}>}
 */
export function findReportPaths(html) {
  const found = new Map();
  for (const m of String(html).matchAll(/\/blog\/(\d{4}-\d{2}-\d{2})-([a-z0-9-]*capability-update[a-z0-9-]*)\//g)) {
    found.set(m[0], m[1]);
  }
  return [...found.entries()]
    .map(([path, date]) => ({ path, date }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * Figure-data JSON files a post links to, in page order, de-duplicated.
 * @returns {string[]} site-relative paths
 */
export function findChartRefs(html, slug) {
  if (!slug) return [];
  const re = new RegExp(`/assets/images/${slug.replace(/[^a-z0-9-]/g, '')}/[0-9a-f]{8,}\\.json`, 'g');
  return [...new Set(String(html).match(re) ?? [])];
}

/**
 * @param {object} doc parsed `headline/panel2` JSON
 * @param {{now?: Date}} [opts]
 * @returns {{models: Array<{alias:string, releaseDate:string, p50Minutes:number,
 *             ciLow:number|null, ciHigh:number|null, ci80Low:number|null, ci80High:number|null, frontier:boolean}>,
 *            trend: {months:number, ciLowMonths:number|null, ciHighMonths:number|null, from:string|null, to:string|null,
 *                    fromMinutes:number|null, toMinutes:number|null, r2:number|null}|null,
 *            taskLimitMinutes: number|null, throughDate: string|null, throughModel: string|null, errors: string[]}}
 */
export function extractCombinedHorizons(doc, { now = new Date() } = {}) {
  const errors = [];
  const empty = { models: [], trend: null, taskLimitMinutes: null, throughDate: null, throughModel: null, errors };

  if (doc?.chart !== REPORT_CHART) {
    errors.push(`metr: expected chart "${REPORT_CHART}", found "${doc?.chart ?? 'none'}"`);
    return empty;
  }
  const tables = doc.panels?.[0]?.tables ?? [];
  const rowsOf = (name) => tables.find((t) => t.name === name)?.rows ?? [];

  const models = [];
  for (const r of rowsOf('models').filter((x) => x.series === REPORT_SERIES)) {
    const p50 = num(r.horizon_minutes);
    const releaseDate = isoDay(r.released);
    if (!r.model || !(p50 > 0) || !releaseDate) {
      errors.push(`metr: skipped a malformed model row (${JSON.stringify(r.model ?? null)})`);
      continue;
    }
    // An interval that does not bracket its own estimate is a feed problem; drop it, keep the model.
    const band = (lo, hi) => {
      const a = num(lo);
      const b = num(hi);
      return a > 0 && b > 0 && a <= p50 && p50 <= b ? [a, b] : [null, null];
    };
    const [ciLow, ciHigh] = band(r.horizon_minutes_low_95, r.horizon_minutes_high_95);
    const [ci80Low, ci80High] = band(r.horizon_minutes_low_80, r.horizon_minutes_high_80);
    models.push({ alias: String(r.model).trim(), releaseDate, p50Minutes: p50, ciLow, ciHigh, ci80Low, ci80High, frontier: r.frontier === true });
  }
  if (models.length < 8) {
    errors.push(`metr: only ${models.length} usable model rows in the combined-suite table (expected at least 8)`);
    return empty;
  }
  if (models.some((m) => Date.parse(m.releaseDate) > now.getTime() + 2 * DAY_MS)) {
    errors.push('metr: a model release date lies in the future — refusing the report');
    return empty;
  }

  const newest = models.reduce((b, m) => (m.releaseDate > b.releaseDate ? m : b));

  let trend = null;
  const t = rowsOf('frontier trends').find((x) => x.series === REPORT_SERIES);
  const months = num(t?.doubling_months);
  if (months !== null && months > 0.5 && months < 24) {
    trend = {
      months,
      ciLowMonths: num(t.doubling_months_low_95),
      ciHighMonths: num(t.doubling_months_high_95),
      from: isoDay(t.from),
      to: isoDay(t.to),
      fromMinutes: num(t.horizon_minutes_from),
      toMinutes: num(t.horizon_minutes_to),
      r2: num(t.r_squared),
    };
  } else {
    errors.push(`metr: doubling time ${months === null ? 'missing' : months} is outside 0.5–24 months — not using it`);
  }

  const limit = num(rowsOf('task limits').find((x) => x.task_set === REPORT_SERIES)?.longest_task_minutes);

  return {
    models,
    trend,
    taskLimitMinutes: limit > 0 ? limit : null,
    throughDate: newest.releaseDate,
    throughModel: newest.alias,
    errors,
  };
}
