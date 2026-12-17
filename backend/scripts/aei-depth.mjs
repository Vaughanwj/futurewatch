/**
 * Prints what the automated Economic Index adapter reads, without running the pipeline:
 * the breadth and depth that would feed `anthropicEconIndex`, and where each came from.
 * (The recipe lives in src/domain/econ-index.js; this is a way to look at it.)
 *
 *   node scripts/aei-depth.mjs
 *
 * Network only; writes nothing.
 */
import { createEconIndexAdapter } from '../src/adapters/econ-index-adapter.js';
import { normalizeEconIndex } from '../src/domain/anchors.js';

const r = await createEconIndexAdapter().fetch();
for (const e of r.errors) console.log(`ERROR  ${e}`);
const i = r.indicators.anthropicEconIndex;
if (!i) {
  console.log('no reading — the pipeline would keep the manual entry in futurewatch-manual.json');
  process.exit(1);
}
console.log(`breadth ${i.raw.breadth} (${i.raw.breadthMonth}, ${i.raw.releasePage})`);
console.log(`depth   ${i.raw.depth} (labor_market_impacts/${i.raw.depthRelease})`);
console.log(`asOf    ${i.asOf}`);
console.log(`indicator ${normalizeEconIndex(i.raw.breadth, i.raw.depth)}`);
