/**
 * HLE-Diamond — pure parsing; no I/O.
 *
 * Why this exists (decision D13): Epoch's `hle_external.csv` is a copy of the
 * ORIGINAL Humanity's Last Exam leaderboard, and it stopped getting new models
 * on 2026-10-07. The benchmark's maintainers (Center for AI Safety + Scale AI)
 * moved their reporting to HLE-Diamond on 2026-09-22 — a 1,000-question
 * refined subset, after a year of cleaning (the original set has known wrong
 * answer keys; Epoch's own review rates it "Flawed"). The numbers now live on
 * the maintainers' page, lastexam.ai/blog/hle-diamond, which is kept current
 * (it lists models released after the post's date). Epoch's archive does not
 * carry it, so the basket reads it from the source.
 *
 * What is read: the headline chart — accuracy WITHOUT tools, reasoning "high"
 * (the page's default view). The page also offers reasoning "max" and a
 * with-tools chart; one setting is used consistently so the number is
 * comparable over time. Each bar carries an aria-label "<Model>: Accuracy
 * NN.N%" in the server-rendered HTML, so no JavaScript is needed.
 *
 * The page gives no release dates; they are taken from Epoch's ECI table by
 * model name. A model Epoch has not listed yet is dated to the day it was first
 * seen here — an upper bound, flagged in the row's note.
 */
import { HLE_DIAMOND_FILE } from './epoch-extract.js';

export const HLE_DIAMOND_URL = 'https://lastexam.ai/blog/hle-diamond';
export const HLE_DIAMOND_MIN_MODELS = 8;
const FIGURE_LABEL = 'HLE-Diamond: accuracy by model';

const decode = (s) =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").trim();

/**
 * @param {string} html the server-rendered page
 * @returns {{models: Array<{name:string, score:number}>, errors: string[]}} score as a 0–1 fraction
 */
export function parseHleDiamond(html) {
  const text = String(html ?? '');
  const fig = text.match(new RegExp(`<figure[^>]*aria-label="${FIGURE_LABEL}"[^>]*>([\\s\\S]*?)</figure>`));
  if (!fig) return { models: [], errors: [`hle-diamond: chart "${FIGURE_LABEL}" not found on the page — layout may have changed`] };

  const seen = new Set();
  const models = [];
  const errors = [];
  for (const m of fig[1].matchAll(/aria-label="([^"]+?): Accuracy:? ?(\d+(?:\.\d+)?)%"/g)) {
    const name = decode(m[1]);
    const pct = Number(m[2]);
    if (seen.has(name)) continue; // desktop and mobile layouts both carry the bars
    seen.add(name);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      errors.push(`hle-diamond: ${name} has an impossible accuracy ${m[2]}%`);
      continue;
    }
    models.push({ name, score: pct / 100 });
  }
  if (models.length < HLE_DIAMOND_MIN_MODELS) {
    errors.push(`hle-diamond: only ${models.length} models parsed (expected ≥${HLE_DIAMOND_MIN_MODELS}) — layout may have changed`);
    return { models: [], errors };
  }
  return { models, errors };
}

/** "Claude Fable 5.2" / "claude-fable-5.2" → "claudefable5.2" (keeps the dot: 5.2 ≠ 52). */
export const modelKey = (name) => String(name ?? '').toLowerCase().replace(/[^a-z0-9.]+/g, '');

/** ECI rows → Map(modelKey → release date). Earliest date wins if a name repeats. */
export function eciDateIndex(eciRows = []) {
  const out = new Map();
  for (const r of eciRows) {
    const date = String(r.date ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    for (const n of [r['Display name'], r.Model]) {
      const k = modelKey(n);
      if (k && (!out.has(k) || date < out.get(k))) out.set(k, date);
    }
  }
  return out;
}

/**
 * Parsed models → rows shaped like an Epoch table (so the basket extractor
 * treats HLE-Diamond like any other member).
 * @param {{now?: Date}} opts
 */
export function hleDiamondRows(models, eciRows, { now = new Date() } = {}) {
  const dates = eciDateIndex(eciRows);
  const today = now.toISOString().slice(0, 10);
  return models.map((m) => {
    const known = dates.get(modelKey(m.name));
    return {
      'Model version': m.name,
      Name: m.name,
      Accuracy: String(m.score),
      'Release date': known ?? today,
      Notes: known ? '' : 'release date not in Epoch ECI table — dated to first sighting',
    };
  });
}

export { HLE_DIAMOND_FILE };
