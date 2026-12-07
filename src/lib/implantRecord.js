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

/** `narxi` is not a column. Factura, extra prices, and hizmat_turi are columns. */
export const IMPLANT_GHOST_COLUMNS = ['narxi'];

/**
 * Write `price` as the unit the clinician typed.
 * A legacy `narxi` is copied in, then removed. The factura grand total is not the unit price.
 */
export function prepareImplantWrite(record) {
  const next = { ...(record || {}) };
  if (!next.service_name && next.hizmat_turi) next.service_name = next.hizmat_turi;
  if (!next.hizmat_turi && next.service_name) next.hizmat_turi = next.service_name;
  const price = canonicalImplantPrice(next);
  if (price != null) next.price = price;
  delete next.narxi;
  return next;
}

/** Call after notes are encoded. `narxi` is not sent. The other fields stay on the row. */
export function stripImplantGhostColumns(record) {
  const next = { ...(record || {}) };
  for (const column of IMPLANT_GHOST_COLUMNS) delete next[column];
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
