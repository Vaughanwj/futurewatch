/**
 * Anthropic Economic Index → the `anthropicEconIndex` reading (decision D13/D14). Pure; no I/O.
 *
 *   breadth = share of occupations with ≥25% of their O*NET tasks seen in Chat and Cowork
 *             conversations. Anthropic states it in the prose of each monthly data-release
 *             page ("…from 4.6% in April 2024 to 10.5% in October 2026"), so it is read
 *             from that sentence — the only place the figure is published.
 *   depth   = employment-weighted mean "observed exposure": the occupations in
 *             labor_market_impacts/<release>/job_exposure.csv averaged within each of the 22
 *             SOC major groups, the groups weighted by BLS May 2023 employment (the BLS file
 *             bundled in the same dataset — BLS itself refuses automated downloads).
 *
 * Both are shares of total work, not of AI traffic (anchor-tables.md, P3). Every parser
 * here refuses what it does not recognise: a sentence that moved or a column that
 * changed yields an error, never a plausible-looking wrong number.
 */

export const HF_DATASET = 'https://huggingface.co/datasets/Anthropic/EconomicIndex';
export const HF_TREE_URL = 'https://huggingface.co/api/datasets/Anthropic/EconomicIndex/tree/main/labor_market_impacts';
export const BLS_WEIGHTS_URL = `${HF_DATASET}/resolve/main/release_2025_02_10/bls_employment_may_2023.csv`;
export const RELEASE_INDEX_URL = 'https://www.anthropic.com/research';
export const exposureUrl = (release) => `${HF_DATASET}/resolve/main/labor_market_impacts/${release}/job_exposure.csv`;
export const releasePageUrl = (slug) => `https://www.anthropic.com/research/${slug}`;

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const SLUG_RE = /economic-index-data-release-(january|february|march|april|may|june|july|august|september|october|november|december)-(\d{4})/g;

/** How many months back from now the release pages are looked for when the index page lists none. */
export const RELEASE_LOOKBACK_MONTHS = 4;

const slugOf = (year, monthIdx) => `economic-index-data-release-${MONTHS[monthIdx]}-${year}`;

/**
 * Data-release page slugs to try, newest first: every release the research index links, plus the
 * predictable slug for each of the last few months (in case the index no longer lists one).
 * @param {string} indexHtml the anthropic.com/research page ('' if unreadable)
 * @param {Date} now
 */
export function releaseCandidates(indexHtml, now, lookback = RELEASE_LOOKBACK_MONTHS) {
  const found = new Map(); // slug -> sortable month number
  for (const m of String(indexHtml ?? '').matchAll(SLUG_RE)) {
    found.set(m[0], Number(m[2]) * 12 + MONTHS.indexOf(m[1]));
  }
  const nowN = now.getUTCFullYear() * 12 + now.getUTCMonth();
  for (let back = 0; back <= lookback; back++) {
    const n = nowN - back;
    found.set(slugOf(Math.floor(n / 12), n % 12), n);
  }
  // a release can't be from next month or later — ignore anything that looks future-dated
  return [...found.entries()].filter(([, n]) => n <= nowN + 1).sort((a, b) => b[1] - a[1]).map(([slug]) => slug);
}

/**
 * Pull the breadth figure out of one data-release page.
 * @returns {{breadth: number|null, month: string|null, publishedAt: string|null, errors: string[]}}
 *   breadth is a 0–1 fraction; month is the data month ('2026-10').
 */
export function parseBreadth(html) {
  const text = String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/\s+/g, ' ');
  const published = String(html ?? '').match(/"datePublished"\s*:\s*"(\d{4}-\d{2}-\d{2})/)?.[1] ?? null;

  // "…at least 25% of tasks have appeared… That share … from 4.6% in April 2024 to 10.5% in October 2026"
  const at = text.search(/at least 25% of (?:their )?(?:O\*NET )?tasks/i);
  if (at < 0) return { breadth: null, month: null, publishedAt: published, errors: ['econ-index: the “at least 25% of tasks” sentence is not on the release page'] };
  const m = text.slice(at, at + 700).match(/\bto (\d{1,2}(?:\.\d+)?)% in (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})/i);
  if (!m) return { breadth: null, month: null, publishedAt: published, errors: ['econ-index: found the 25% sentence but not its “to X% in <month> <year>” figure'] };
  const pct = Number(m[1]);
  if (!(pct > 0 && pct <= 60)) return { breadth: null, month: null, publishedAt: published, errors: [`econ-index: breadth ${pct}% is outside the plausible 0–60% range`] };
  const month = `${m[3]}-${String(MONTHS.indexOf(m[2].toLowerCase()) + 1).padStart(2, '0')}`;
  return { breadth: Math.round(pct * 10) / 1000, month, publishedAt: published, errors: [] };
}

/** Newest `labor_market_impacts/<yyyy_mm>` release names from the HF tree listing, newest first. */
export function exposureReleases(tree) {
  if (!Array.isArray(tree)) return [];
  return tree
    .filter((e) => e?.type === 'directory' && /^labor_market_impacts\/\d{4}_\d{2}$/.test(e.path ?? ''))
    .map((e) => e.path.split('/')[1])
    .sort()
    .reverse();
}

// SOC major group → the BLS file's group title (it appends " Occupations" to some).
export const SOC_GROUPS = {
  Management: '11', 'Business and Financial Operations': '13', 'Computer and Mathematical': '15',
  'Architecture and Engineering': '17', 'Life, Physical, and Social Science': '19', 'Community and Social Service': '21',
  Legal: '23', 'Educational Instruction and Library': '25', 'Arts, Design, Entertainment, Sports, and Media': '27',
  'Healthcare Practitioners and Technical': '29', 'Healthcare Support': '31', 'Protective Service': '33',
  'Food Preparation and Serving Related': '35', 'Building and Grounds Cleaning and Maintenance': '37',
  'Personal Care and Service': '39', 'Sales and Related': '41', 'Office and Administrative Support': '43',
  'Farming, Fishing, and Forestry': '45', 'Construction and Extraction': '47', 'Installation, Maintenance, and Repair': '49',
  Production: '51', 'Transportation and Material Moving': '53',
};
export const MIN_OCCUPATIONS = 600;

/**
 * @param {Array<Object<string,string>>} exposureRows parsed job_exposure.csv (occ_code, observed_exposure)
 * @param {Array<Object<string,string>>} blsRows parsed bls_employment_may_2023.csv
 * @returns {{depth: number|null, occupations: number, unweighted: number|null, errors: string[]}}
 */
export function employmentWeightedDepth(exposureRows, blsRows) {
  const exposure = (exposureRows ?? [])
    .map((r) => ({ group: String(r.occ_code ?? '').slice(0, 2), e: Number(r.observed_exposure) }))
    .filter((r) => /^\d{2}$/.test(r.group) && Number.isFinite(r.e) && r.e >= 0 && r.e <= 1);
  if (exposure.length < MIN_OCCUPATIONS) {
    return { depth: null, occupations: exposure.length, unweighted: null, errors: [`econ-index: only ${exposure.length} usable occupations in job_exposure.csv (need ${MIN_OCCUPATIONS}+) — columns may have changed`] };
  }
  const weights = {};
  for (const r of blsRows ?? []) {
    const code = SOC_GROUPS[String(r['SOC or O*NET-SOC 2019 Title'] ?? '').replace(/ Occupations$/, '')];
    const w = Number(r.bls_distribution);
    if (code && Number.isFinite(w) && w > 0) weights[code] = w;
  }
  if (Object.keys(weights).length !== 22) {
    return { depth: null, occupations: exposure.length, unweighted: null, errors: [`econ-index: BLS employment weights cover ${Object.keys(weights).length} of 22 SOC major groups`] };
  }
  const byGroup = {};
  for (const r of exposure) (byGroup[r.group] ||= []).push(r.e);
  const missing = Object.keys(byGroup).filter((g) => !(g in weights));
  if (missing.length) return { depth: null, occupations: exposure.length, unweighted: null, errors: [`econ-index: no employment weight for SOC groups ${missing.join(', ')}`] };

  const jobs = Object.keys(byGroup).reduce((s, g) => s + weights[g], 0);
  const depth = Object.entries(byGroup).reduce((s, [g, a]) => s + weights[g] * (a.reduce((x, y) => x + y, 0) / a.length), 0) / jobs;
  const unweighted = exposure.reduce((s, r) => s + r.e, 0) / exposure.length;
  if (!(depth > 0 && depth < 0.5)) return { depth: null, occupations: exposure.length, unweighted, errors: [`econ-index: depth ${depth.toFixed(4)} is outside the plausible 0–0.5 range`] };
  return { depth: Math.round(depth * 10000) / 10000, occupations: exposure.length, unweighted, errors: [] };
}
