/** Canonical implant price. `price` is the stored column. `narxi` is the same value. `cost` is the legacy column. */

export function readMoney(value) {
  if (value == null || value === '') return null;
  const n = Number(String(value).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** One number for every implant window. Null when nothing was stored. */
export function canonicalImplantPrice(record) {
  const price = readMoney(record?.price);
  if (price != null) return price;
  const narxi = readMoney(record?.narxi);
  if (narxi != null) return narxi;
  const cost = readMoney(record?.cost);
  if (cost != null && cost !== 0) return cost;
  return null;
}

/** Write `price` only. A legacy `narxi` is copied in, then removed so PostgREST never sees that column. */
export function prepareImplantWrite(record) {
  const next = { ...(record || {}) };
  const price = canonicalImplantPrice(next);
  if (price != null) next.price = price;
  delete next.narxi;
  return next;
}

/** Reads expose the same number on `price` and `narxi` so older views cannot drift. */
export function normalizeImplantRead(record) {
  if (!record || typeof record !== 'object') return record;
  const price = canonicalImplantPrice(record);
  if (price == null) return { ...record };
  return { ...record, price, narxi: price };
}

export const IMPLANT_COLUMNS_NEVER_DROP = [
  'price',
  'service_name',
  'service_custom',
  'services_list',
  'tooth_data_map',
  'incomplete_data',
  'needs_fill',
];
