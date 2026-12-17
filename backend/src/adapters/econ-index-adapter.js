/**
 * Anthropic Economic Index adapter — `anthropicEconIndex`, automated (D14).
 * See domain/econ-index.js for what the two numbers are and why they come from where they do.
 *
 * All-or-nothing: if either half cannot be read, this returns no indicator and says why, so the
 * pipeline keeps the manual entry in futurewatch-manual.json (which index.js runs this adapter
 * after, and which therefore stays the fallback). A breadth from one month mixed with a depth
 * from another would be a silently inconsistent reading; a stale-but-whole one is flagged by
 * its own date.
 */
import axios from 'axios';
import { parseCsv } from '../domain/csv.js';
import {
  HF_TREE_URL, BLS_WEIGHTS_URL, RELEASE_INDEX_URL, exposureUrl, releasePageUrl,
  releaseCandidates, parseBreadth, exposureReleases, employmentWeightedDepth,
} from '../domain/econ-index.js';

const UA = 'FutureWatch-meter/1.0 (+https://futurewatch.ai)';

async function defaultGetText(url) {
  const { data } = await axios.get(url, { timeout: 30000, responseType: 'text', headers: { 'User-Agent': UA } });
  return String(data);
}
const jsonOf = async (getText, url) => JSON.parse(await getText(url));

async function readDepth(getText) {
  let releases;
  try {
    releases = exposureReleases(await jsonOf(getText, HF_TREE_URL));
  } catch (err) {
    return { errors: [`econ-index: could not list the Hugging Face releases: ${err.message}`] };
  }
  if (!releases.length) return { errors: ['econ-index: no labor_market_impacts/<yyyy_mm> release found on Hugging Face'] };

  let bls;
  try {
    bls = parseCsv(await getText(BLS_WEIGHTS_URL));
  } catch (err) {
    return { errors: [`econ-index: could not read the BLS employment weights: ${err.message}`] };
  }
  const errors = [];
  for (const release of releases.slice(0, 3)) { // newest release that has the file and parses
    try {
      const d = employmentWeightedDepth(parseCsv(await getText(exposureUrl(release))), bls);
      if (d.depth !== null) return { depth: d.depth, release, occupations: d.occupations, errors: [] };
      errors.push(...d.errors.map((e) => `${e} (${release})`));
    } catch (err) {
      errors.push(`econ-index: could not read ${release}/job_exposure.csv: ${err.message}`);
    }
  }
  return { errors };
}

async function readBreadth(getText, now) {
  let indexHtml = '';
  try {
    indexHtml = await getText(RELEASE_INDEX_URL);
  } catch { /* the predictable slugs below still get tried */ }
  const errors = [];
  for (const slug of releaseCandidates(indexHtml, now)) {
    let html;
    try {
      html = await getText(releasePageUrl(slug));
    } catch (err) {
      if (err?.response?.status !== 404) errors.push(`econ-index: ${slug}: ${err.message}`);
      continue; // a month with no release page yet
    }
    const b = parseBreadth(html);
    if (b.breadth !== null) return { ...b, slug, errors: [] };
    errors.push(...b.errors.map((e) => `${e} (${slug})`)); // newest page lacks it → try the previous release
  }
  if (!errors.length) errors.push('econ-index: no Economic Index data-release page found');
  return { errors };
}

/** @param {{getText?: (url:string)=>Promise<string>, now?: ()=>Date}} [deps] */
export function createEconIndexAdapter({ getText = defaultGetText, now = () => new Date() } = {}) {
  return {
    async fetch() {
      const t0 = Date.now();
      const [depth, breadth] = await Promise.all([readDepth(getText), readBreadth(getText, now())]);
      const errors = [...depth.errors, ...breadth.errors];
      if (errors.length || depth.depth === undefined || breadth.breadth === undefined) {
        return { indicators: {}, fetchMs: Date.now() - t0, errors: errors.length ? errors : ['econ-index: no reading'] };
      }
      return {
        indicators: {
          anthropicEconIndex: {
            value: null, // normalized by the domain from raw
            raw: { breadth: breadth.breadth, depth: depth.depth, breadthMonth: breadth.month, depthRelease: depth.release, releasePage: breadth.slug },
            asOf: breadth.publishedAt ?? now().toISOString().slice(0, 10),
            source: `Anthropic Economic Index (automated): breadth = share of occupations with ≥25% of O*NET tasks seen in Chat and Cowork, ${breadth.month}, from ${releasePageUrl(breadth.slug)}; depth = employment-weighted observed exposure, Hugging Face Anthropic/EconomicIndex labor_market_impacts/${depth.release} weighted by BLS May 2023 employment`,
            confidence: 'provisional',
          },
        },
        fetchMs: Date.now() - t0,
        errors: [],
      };
    },
  };
}

export const econIndexAdapter = createEconIndexAdapter();
