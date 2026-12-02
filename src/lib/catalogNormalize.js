/** Display names for the default catalog. Does not rename rows already stored for a clinic. */

export function canonicalServiceName(name) {
  const raw = String(name || '').trim().replace(/[\u2018\u2019\u02BB\u02BC]/g, "'");
  const key = raw.toLowerCase().replace(/['’ʻ`‘]/g, "'");
  if (/babochka|kapalak|butterfly/.test(key)) {
    return raw.replace(/babochka/ig, 'Kapalak');
  }
  if (/protez/.test(key) && !/kapalak|babochka|koronka|karonka|sirkon|implant|vinir/.test(key)) {
    return 'Olinadigan protez';
  }
  if (/tish olish|olib tashlash|tish sug/.test(key)) {
    return raw
      .replace(/tish olish/ig, "Tish sug'urish")
      .replace(/olib tashlash/ig, "Tish sug'urish");
  }
  return raw;
}

/** Hide a second catalog row that is the same service at the same price. */
export function collapseCatalog(services) {
  const seen = new Set();
  const out = [];
  for (const row of services || []) {
    const name = canonicalServiceName(row?.name).toLowerCase();
    const price = Number(row?.price) || 0;
    const key = `${name}|${price}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...row, name: canonicalServiceName(row?.name) });
  }
  return out;
}

export const DEFAULT_BRACE_PRICES = {
  metal: 5000000,
  ceramic: 7000000,
  upper: 3500000,
  lower: 3200000,
};

export const DEFAULT_KAPALAK_PRICE = 600000;
export const DEFAULT_DENTURE_PRICE = 1200000;
