/**
 * Reproduces the `depth` half of the anthropicEconIndex input (decision D13).
 *
 *   depth = employment-weighted mean of Anthropic's "observed exposure" across
 *   occupations: each occupation's score from labor_market_impacts/<release>/
 *   job_exposure.csv, averaged within its SOC major group, then the 22 groups
 *   weighted by BLS employment (bls_employment_may_2023.csv, bundled in the same
 *   dataset — BLS itself refuses automated downloads).
 *
 * Usage:  node scripts/aei-depth.mjs [release]      (default 2026_12)
 * Reads ~40 KB from huggingface.co/datasets/Anthropic/EconomicIndex; writes nothing.
 * `breadth` is not computed here: Anthropic publishes it in the release text
 * (share of occupations with >=25% of tasks covered) — read it from the page.
 */
import { parseCsv } from '../src/domain/csv.js';

const BASE = 'https://huggingface.co/datasets/Anthropic/EconomicIndex/resolve/main';
const release = process.argv[2] ?? '2026_12';

const GROUPS = {
  Management: '11', 'Business and Financial Operations': '13', 'Computer and Mathematical': '15',
  'Architecture and Engineering': '17', 'Life, Physical, and Social Science': '19', 'Community and Social Service': '21',
  Legal: '23', 'Educational Instruction and Library': '25', 'Arts, Design, Entertainment, Sports, and Media': '27',
  'Healthcare Practitioners and Technical': '29', 'Healthcare Support': '31', 'Protective Service': '33',
  'Food Preparation and Serving Related': '35', 'Building and Grounds Cleaning and Maintenance': '37',
  'Personal Care and Service': '39', 'Sales and Related': '41', 'Office and Administrative Support': '43',
  'Farming, Fishing, and Forestry': '45', 'Construction and Extraction': '47', 'Installation, Maintenance, and Repair': '49',
  Production: '51', 'Transportation and Material Moving': '53',
};

const get = async (path) => {
  const res = await fetch(`${BASE}/${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return parseCsv(await res.text());
};

const exposure = (await get(`labor_market_impacts/${release}/job_exposure.csv`))
  .map((r) => ({ group: r.occ_code.slice(0, 2), e: Number(r.observed_exposure) }))
  .filter((r) => Number.isFinite(r.e));
const employment = {};
for (const r of await get('release_2025_02_10/bls_employment_may_2023.csv')) {
  const code = GROUPS[r['SOC or O*NET-SOC 2019 Title'].replace(/ Occupations$/, '')];
  if (code) employment[code] = Number(r.bls_distribution);
}
if (Object.keys(employment).length !== 22) throw new Error(`expected 22 SOC groups with employment, got ${Object.keys(employment).length}`);

const byGroup = {};
for (const r of exposure) (byGroup[r.group] ||= []).push(r.e);
const missing = Object.keys(byGroup).filter((g) => !(g in employment));
if (missing.length) throw new Error(`no employment weight for SOC groups: ${missing.join(', ')}`);
const jobs = Object.keys(byGroup).reduce((s, g) => s + employment[g], 0);
const depth = Object.entries(byGroup).reduce((s, [g, a]) => s + employment[g] * (a.reduce((x, y) => x + y, 0) / a.length), 0) / jobs;

console.log(`release ${release}: ${exposure.length} occupations, ${Object.keys(byGroup).length} SOC groups`);
console.log(`unweighted mean observed exposure : ${(exposure.reduce((s, r) => s + r.e, 0) / exposure.length).toFixed(4)}`);
console.log(`employment-weighted (depth)       : ${depth.toFixed(4)}`);
