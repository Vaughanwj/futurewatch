// Fixture builders for Epoch's archive shapes — small, but with the real
// column names and the real quirks (undated rows, variant rows per model,
// blank scores). Not a test file: node --test only runs *.test.js.
import { zipSync, strToU8 } from 'fflate';

// Newest basket-member row in the default archive: just before the tests' clock (2026-10-02).
export const CURRENT = '2026-09-28';

const esc = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export function toCsv(columns, rows) {
  return [columns.join(','), ...rows.map((r) => columns.map((c) => esc(r[c])).join(','))].join('\n') + '\n';
}

/** n synthetic rows with scores rising 0.30→top, one every `stepDays` (12) days — from 2025-01-01, or ending at `end`. */
export function scoreRows(n, top, { scoreCol = 'mean_score', extra = {}, stepDays = 12, end = null } = {}) {
  // `end` anchors the NEWEST row to a date (so a fixture can look current or dormant);
  // without it the series starts 2025-01-01.
  const t0 = end ? Date.parse(end) - (n - 1) * stepDays * 86400000 : Date.UTC(2025, 0, 1);
  return Array.from({ length: n }, (_, i) => ({
    'Model version': `model-${i}_high`,
    [scoreCol]: (0.3 + ((top - 0.3) * i) / (n - 1)).toFixed(4),
    'Release date': new Date(t0 + i * stepDays * 86400000).toISOString().slice(0, 10),
    Organization: 'TestOrg',
    ...extra,
  }));
}

export function eciRows({ gpt5 = 150.0, gpt4 = 121.6, top = 167.35, n = 60 } = {}) {
  const rows = Array.from({ length: n }, (_, i) => ({
    Model: `Filler ${i}`,
    'Display name': `Filler ${i}`,
    eci: (100 + i * 0.5).toFixed(2),
    eci_ci_low: '',
    eci_ci_high: '',
    date: `2025-0${(i % 9) + 1}-15`,
  }));
  rows.push({ Model: 'GPT-5', 'Display name': 'GPT-5', eci: gpt5, eci_ci_low: '', eci_ci_high: '', date: '2025-08-07' });
  rows.push({ Model: 'GPT-4 (Mar 2023)', 'Display name': 'GPT-4 (Mar 2023)', eci: gpt4, eci_ci_low: '', eci_ci_high: '', date: '2023-03-14' });
  rows.push({ Model: 'Top Model', 'Display name': 'Top Model', eci: top, eci_ci_low: '164', eci_ci_high: '172', date: '2026-09-22' });
  return rows;
}
export const ECI_COLS = ['Model', 'Display name', 'eci', 'eci_ci_low', 'eci_ci_high', 'date'];

/** Every file the adapters read, as CSV text. Override (or null out) pieces per test. */
export function buildArchiveFiles(overrides = {}) {
  return {
    'epoch_capabilities_index/eci_scores.csv': toCsv(ECI_COLS, eciRows()),
    'model_metadata.csv': toCsv(['model_version', 'display_name'], [
      { model_version: 'm-b', display_name: 'Model B (Early)' },
      { model_version: 'm-a', display_name: 'Model A (unknown thinking)' },
    ]),
    'gpqa_diamond.csv': toCsv(['Model version', 'mean_score', 'Release date'], scoreRows(30, 0.95, { end: CURRENT })),
    'swe_bench_verified.csv': toCsv(['Model version', 'mean_score', 'Release date'], scoreRows(30, 0.83, { end: CURRENT })),
    'frontiermath_tiers_1_3_v2.csv': toCsv(['Model version', 'mean_score', 'Release date'], scoreRows(30, 0.85, { end: CURRENT })),
    'hle_external.csv': toCsv(['Model version', 'Accuracy', 'Release date'], scoreRows(30, 0.55, { scoreCol: 'Accuracy', end: CURRENT })),
    // B-2026.2 members (D13). Sizes sit above each member's minRows.
    'scicode_external.csv': toCsv(['Model version', 'Score', 'Release date'], scoreRows(120, 0.68, { scoreCol: 'Score', stepDays: 3, end: CURRENT })),
    'cursorbench_external.csv': toCsv(['Model version', 'Score', 'Release date'], scoreRows(40, 0.68, { scoreCol: 'Score', stepDays: 9, end: CURRENT })),
    'gdp_pdf_external.csv': toCsv(['Model version', 'GDP.pdf score', 'Release date'], scoreRows(25, 0.56, { scoreCol: 'GDP.pdf score', stepDays: 14, end: CURRENT })),
    'vending_bench_2_external.csv': toCsv(
      ['Model version', 'Score', 'Release date', 'Name', 'Organization'],
      scoreRows(6, 0.3).map((r, i) => ({ ...r, Score: 1000 * (i + 1), Name: `Vend ${i}` }))
    ),
    'posttrainbench_external.csv': toCsv(
      ['Model version', 'Scaffold', 'Average (%)', 'Release date', 'Organization'],
      scoreRows(6, 0.42, { scoreCol: 'Average (%)', extra: { Scaffold: 'Claude Code' } })
    ),
    'os_world_external.csv': toCsv(['Model version', 'Score', 'Release date'], [
      { 'Model version': '', Score: '65.4', 'Release date': '' }, // agent-only row, undated
      { 'Model version': 'a', Score: '50.0', 'Release date': '2025-06-01' },
      { 'Model version': 'b', Score: '72.1', 'Release date': '2026-02-17' },
    ]),
    'terminalbench_external.csv': toCsv(['Model version', 'Agent', 'Accuracy mean', 'Release date', 'Name'], [
      { 'Model version': 'm1_unknown', Agent: 'A1', 'Accuracy mean': '0.50', 'Release date': '2025-09-01', Name: 'M1' },
      { 'Model version': 'm1_unknown', Agent: 'A2', 'Accuracy mean': '0.60', 'Release date': '2025-09-01', Name: 'M1' },
      { 'Model version': 'm2_unknown', Agent: 'A1', 'Accuracy mean': '0.847', 'Release date': '2026-04-23', Name: 'M2' },
    ]),
    'metr_time_horizons_external.csv': toCsv(
      ['Model version', 'Time horizon', 'Release date', 'CI_high', 'CI_low', 'Time Horizon (80%)', 'METR version'],
      [
        { 'Model version': 'gpt2-xl', 'Time horizon': '0.07', 'Release date': '2019-11-05', 'METR version': 'METR-Horizon-v1.0' },
        { 'Model version': 'm-a_unknown', 'Time horizon': '300', 'Release date': '2026-02-05', CI_high: '900', CI_low: '100', 'Time Horizon (80%)': '60', 'METR version': 'METR-Horizon-v1.1' },
        { 'Model version': 'm-a_unknown', 'Time horizon': '310', 'Release date': '2026-02-05', 'METR version': '' },
        { 'Model version': 'm-b', 'Time horizon': '1044.78', 'Release date': '2026-04-07', CI_high: '3304', CI_low: '508', 'Time Horizon (80%)': '185.9', 'METR version': 'METR-Horizon-v1.1' },
        { 'Model version': 'undated', 'Time horizon': '5000', 'Release date': '', 'METR version': 'METR-Horizon-v1.1' },
      ]
    ),
    ...overrides,
  };
}

export function buildArchiveZip(overrides = {}) {
  const entries = {};
  for (const [name, content] of Object.entries(buildArchiveFiles(overrides))) {
    if (content !== null) entries[name] = strToU8(content);
  }
  entries['README.md'] = strToU8('unused'); // proves the filter ignores unlisted entries
  return zipSync(entries);
}

// HLE-Diamond as the maintainers' page serves it: four figures, the headline one
// holding each model's bar twice (mobile list + desktop chart). Names chosen to
// join the fixture ECI table ('Top Model', 'GPT-5', 'Filler n'); one is unlisted.
const HLE_BARS = [
  ['Top Model', 74.3], ['GPT-5', 66.3], ['Filler 1', 65.2], ['Filler 2', 63.6], ['Filler 3', 58.3],
  ['Filler 4', 54.6], ['Filler 5', 34.7], ['Unlisted Model', 29.5],
];
export function hleDiamondHtml({ bars = HLE_BARS, figure = 'HLE-Diamond: accuracy by model' } = {}) {
  const svg = bars.map(([n, p]) => `<g aria-label="${n}: Accuracy ${p}%"><rect/></g>`).join('');
  const list = bars.map(([, p]) => `<li><div aria-label="Accuracy: ${p}%"></div></li>`).join('');
  const other = bars.map(([n]) => `<g aria-label="${n}: Accuracy 12.5%"></g>`).join('');
  return `<main><figure class="m-0" aria-label="${figure}"><ul>${list}</ul><svg>${svg}</svg></figure>` +
    `<figure aria-label="Reasoning and Knowledge Partitions: accuracy by model"><svg>${other}</svg></figure></main>`;
}
export const HLE_DIAMOND_PAGE = hleDiamondHtml();
