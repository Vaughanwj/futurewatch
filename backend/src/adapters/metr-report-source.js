/**
 * METR capability-update report fetcher.
 *
 * Finds METR's newest "capability update" post (listed on metr.org/research/),
 * reads the post's own HTML for the figure-data JSON files it links to, and
 * walks them until it reaches chart `headline/panel2` — the combined
 * TH1.1 + TH2 time-horizon figure (domain/metr-report.js says what is in it).
 * The files have content-hashed names, so the chart is identified by its own
 * `chart` field, never by file name.
 *
 * Cost: about 0.15 MB (research page) + 0.75 MB (post) + ~0.4 MB (the seven
 * figure files that precede panel2) a day, from a static site that publishes
 * this data under CC-BY. Failure is never fatal: the caller carries the last
 * reading forward and the error line lands in the snapshot.
 *
 * Both fetchers are injectable so tests run with no network.
 */
import axios from 'axios';
import {
  findReportPaths, findChartRefs, reportSlug, extractCombinedHorizons, REPORT_CHART,
} from '../domain/metr-report.js';

export const METR_ORIGIN = 'https://metr.org';
export const DISCOVERY_PATH = '/research/';
// Used only when the research page cannot be read or lists no capability update:
// the report this adapter was built against (and says so in the error line).
export const KNOWN_REPORT = { path: '/blog/2026-11-20-q4-2026-capability-update/', date: '2026-11-20' };
// panel2 is the 8th figure of the Nov 2026 post; allow for a reshuffled page.
export const MAX_CHART_FETCHES = 20;
// A newest-post failure falls back to the one before it, no further.
const MAX_POSTS_TRIED = 2;

async function defaultGetText(url) {
  const { data } = await axios.get(url, { timeout: 60000, responseType: 'text' });
  return data;
}
async function defaultGetJson(url) {
  const { data } = await axios.get(url, { timeout: 60000, responseType: 'json' });
  return data;
}

async function loadReport(post, { getText, getJson, now }) {
  const errors = [];
  const slug = reportSlug(post.path);
  const postUrl = METR_ORIGIN + post.path;

  let html;
  try {
    html = await getText(postUrl);
  } catch (err) {
    return { report: null, errors: [`metr: could not read ${post.path}: ${err.message}`] };
  }
  const refs = findChartRefs(html, slug);
  if (refs.length === 0) return { report: null, errors: [`metr: ${post.path} links no figure-data files`] };

  let tried = 0;
  for (const ref of refs.slice(0, MAX_CHART_FETCHES)) {
    tried += 1;
    let doc;
    try {
      doc = await getJson(METR_ORIGIN + ref);
    } catch {
      continue; // one unreadable file must not hide the chart behind it
    }
    if (doc?.chart !== REPORT_CHART) continue;

    const x = extractCombinedHorizons(doc, { now });
    errors.push(...x.errors);
    if (x.models.length === 0) return { report: null, errors };
    return {
      report: {
        postPath: post.path,
        postUrl,
        chartUrl: METR_ORIGIN + ref,
        reportDate: post.date,
        models: x.models,
        trend: x.trend,
        taskLimitMinutes: x.taskLimitMinutes,
        throughDate: x.throughDate,
        throughModel: x.throughModel,
      },
      errors,
    };
  }
  errors.push(`metr: chart "${REPORT_CHART}" not found among the ${tried} figure files checked in ${post.path}`);
  return { report: null, errors };
}

/**
 * @param {{getText?:(url:string)=>Promise<string>, getJson?:(url:string)=>Promise<object>, now?:Date}} [deps]
 * @returns {Promise<{report: object|null, errors: string[]}>}
 */
export async function fetchMetrReport({ getText = defaultGetText, getJson = defaultGetJson, now = new Date() } = {}) {
  const errors = [];
  let posts = [];
  try {
    posts = findReportPaths(await getText(METR_ORIGIN + DISCOVERY_PATH));
    if (posts.length === 0) errors.push(`metr: ${DISCOVERY_PATH} lists no capability-update post`);
  } catch (err) {
    errors.push(`metr: could not read ${DISCOVERY_PATH} to find the newest capability report: ${err.message}`);
  }
  if (posts.length === 0) {
    errors.push(`metr: falling back to the known report ${KNOWN_REPORT.path} — a newer one may exist`);
    posts = [KNOWN_REPORT];
  }

  for (const post of posts.slice(0, MAX_POSTS_TRIED)) {
    const res = await loadReport(post, { getText, getJson, now });
    errors.push(...res.errors);
    if (res.report) return { report: res.report, errors };
  }
  return { report: null, errors };
}
