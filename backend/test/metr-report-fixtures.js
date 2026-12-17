// Fixtures for METR's Nov 2026 capability update — the real numbers from its
// `headline/panel2` figure file (metr.org/blog/2026-11-20-q4-2026-capability-update),
// trimmed to what the meter reads. Not a test file: node --test only runs *.test.js.

// [model, released, frontier, p50, lo95, hi95, lo80, hi80] — minutes
const ROWS = [
  ['GPT-4o', '2024-05-13', true, 7.11244, 3.81807, 13.529, 4.62173, 10.7242],
  ['o1', '2024-12-05', true, 35.2501, 15.6642, 66.0704, 21.082, 53.8532],
  ['GPT-5', '2025-08-07', true, 180.559, 97.8775, 334.456, 119.961, 266.347],
  ['Claude Opus 4.5', '2025-11-24', true, 275.373, 144.68, 510.983, 179.143, 412.968],
  ['Claude Opus 4.6', '2026-02-05', true, 384.048, 193.378, 729.588, 245.221, 579.817],
  ['GPT-5.4', '2026-03-05', false, 356.668, 199.457, 592.046, 246.711, 502.137],
  ['Claude Opus 4.7', '2026-04-16', true, 502.97, 257.936, 937.606, 328.035, 750.485],
  ['GPT-5.5', '2026-04-23', true, 664.343, 365.901, 1116.4, 464.167, 935.812],
  ['Claude Opus 4.8', '2026-05-28', true, 710.613, 366.906, 1268.14, 467.109, 1027.66],
  ['Claude Fable 5', '2026-06-09', true, 934.74, 534.843, 1939.3, 657.13, 1393.64],
  ['GPT-5.6 Sol', '2026-07-09', false, 716.592, 393.39, 1239.23, 485.701, 1015.8],
  ['Claude Opus 5', '2026-07-24', true, 1194.81, 566.788, 5174.83, 698.591, 2386.5],
  ['Claude Fable 5.1', '2026-09-01', true, 1812.89, 718.743, 18464.1, 872.55, 5226.63],
  ['GPT-6 Astra', '2026-09-03', true, 2416.33, 791.513, 158701.0, 1000.24, 11319.2],
  ['Claude Opus 5.5', '2026-09-22', false, 2337.38, 714.87, 75176.6, 932.42, 10428.2],
];

export const SERIES = 'TH1.1 and TH2';

export function modelRow([model, released, frontier, p50, lo95, hi95, lo80, hi80]) {
  return {
    series: SERIES, model, released, frontier, horizon_minutes: p50,
    horizon_minutes_low_95: lo95, horizon_minutes_high_95: hi95,
    horizon_minutes_low_80: lo80, horizon_minutes_high_80: hi80,
  };
}

/** The panel2 document, with optional overrides for guard tests. */
export function panel2Doc({ rows = ROWS.map(modelRow), trend, limits, chart = 'headline/panel2' } = {}) {
  return {
    chart,
    title: 'Across TH1.1 and TH2 we find that capabilities are still increasing quickly, doubling roughly every 3.6 months.',
    panels: [
      {
        title: '50% time horizon by model release date',
        tables: [
          { name: 'models', rows },
          {
            name: 'frontier trends',
            rows: [trend === undefined
              ? { series: SERIES, from: '2024-05-13', to: '2026-09-03', horizon_minutes_from: 8.08965, horizon_minutes_to: 1643.2, doubling_months: 3.61275, doubling_months_low_95: 2.08267, doubling_months_high_95: 4.93514, r_squared: 0.985704 }
              : trend],
          },
          {
            name: 'task limits',
            rows: limits ?? [
              { task_set: 'TH1.1', longest_task_minutes: 1800.0 },
              { task_set: SERIES, longest_task_minutes: 12000.0 },
            ],
          },
        ],
      },
    ],
  };
}

// ── the pages around it ──────────────────────────────────────────────────

export const POST_PATH = '/blog/2026-11-20-q4-2026-capability-update/';
export const PANEL2_REF = '/assets/images/q4-2026-capability-update/cad6b5d98261f80c.json';

/** METR's research page: lists the capability update plus unrelated posts. */
export const RESEARCH_HTML = `
  <a href="/blog/2026-11-24-interpreting-a-recent-acceleration-in-pretraining-loss/">x</a>
  <a href="/blog/2026-11-20-q4-2026-capability-update/">AI R&amp;D-relevant model capabilities</a>
  <a href="/blog/2024-03-15-guidelines-for-capability-elicitation/">elicitation</a>
  <a href="/blog/2026-08-20-q3-2026-capability-update/">older</a>`;

/** The post: figure files in page order; panel2 is the third of five here. */
export function postHtml(refs = [
  '/assets/images/q4-2026-capability-update/e6c81d87071da1c5.json',
  '/assets/images/q4-2026-capability-update/92d7aded44320b76.json',
  PANEL2_REF,
  '/assets/images/q4-2026-capability-update/33944de0e3ca08e7.json',
]) {
  return `<html>${refs.map((r) => `<a href="${r}">Data</a><img src="${r}">`).join('\n')}
    <a href="/assets/images/some-other-post/aaaaaaaa11111111.json">not ours</a></html>`;
}

/** getText/getJson stubs over the above; `jsonFor` maps a ref to a document. */
export function stubFetchers({ research = RESEARCH_HTML, posts = {}, jsonFor = {}, log = [] } = {}) {
  const getText = async (url) => {
    log.push(url);
    if (url.endsWith('/research/')) {
      if (research === null) throw new Error('boom: research page down');
      return research;
    }
    const path = url.replace('https://metr.org', '');
    if (posts[path] === null) throw new Error(`boom: ${path} down`);
    if (posts[path] !== undefined) return posts[path];
    throw new Error(`unexpected text url ${url}`);
  };
  const getJson = async (url) => {
    log.push(url);
    const ref = url.replace('https://metr.org', '');
    const doc = jsonFor[ref];
    if (doc === null) throw new Error(`boom: ${ref} down`);
    if (doc !== undefined) return doc;
    return { chart: 'something/else', panels: [] };
  };
  return { getText, getJson, log };
}
