/**
 * HLE-Diamond fetch — the maintainers' own page (lastexam.ai). See
 * domain/hle-diamond.js for why Epoch's archive is not used for this one.
 * Returns {models, errors}; never throws.
 */
import axios from 'axios';
import { parseHleDiamond, HLE_DIAMOND_URL } from '../domain/hle-diamond.js';

async function defaultGetText(url) {
  const { data } = await axios.get(url, {
    timeout: 30000,
    responseType: 'text',
    headers: { 'User-Agent': 'FutureWatch-meter/1.0 (+https://futurewatch.ai)' },
  });
  return String(data);
}

/** @param {{getText?: (url:string)=>Promise<string>}} [deps] */
export async function fetchHleDiamond({ getText = defaultGetText } = {}) {
  let html;
  try {
    html = await getText(HLE_DIAMOND_URL);
  } catch (err) {
    return { models: [], errors: [`hle-diamond: could not read ${HLE_DIAMOND_URL}: ${err.message}`] };
  }
  return parseHleDiamond(html);
}
