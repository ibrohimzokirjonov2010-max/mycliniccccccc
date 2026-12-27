/** Walk-in (Tezkor) service search, payment parsing, and charge math. */

export const WALK_IN_PAY_METHODS = [
  { value: 'Cash', labelKey: 'payments.methods.Cash' },
  { value: 'Card', labelKey: 'payments.methods.Card' },
  { value: 'Transfer', labelKey: 'payments.methods.Transfer' },
];

export const WALK_IN_PAY_METHOD_VALUES = WALK_IN_PAY_METHODS.map((method) => method.value);

export function isWalkInPayMethod(method) {
  return WALK_IN_PAY_METHOD_VALUES.includes(method);
}

export function servicePrice(service) {
  const amount = Number(service?.price);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

export function walkInServicesTotal(services) {
  return (services || []).reduce((sum, service) => sum + servicePrice(service), 0);
}

export function filterWalkInServices(services, query, selectedIds = []) {
  const selected = new Set((selectedIds || []).map(String));
  const needle = String(query || '').trim().toLowerCase();
  const list = (services || []).filter((service) => service && !selected.has(String(service.id)));
  if (!needle) return list.slice(0, 8);
  return list.filter((service) => String(service.name || '').toLowerCase().includes(needle)).slice(0, 12);
}

/**
 * Parse a typed payment. Empty means 0 (full debt).
 * Rejects negatives, non-numeric text, and amounts above the service total.
 */
export function parseWalkInPaidAmount(raw, total) {
  const cap = Math.max(0, Number(total) || 0);
  if (raw == null) return { ok: true, paid: 0, empty: true };
  const text = String(raw).trim().replace(/\s/g, '').replace(',', '.');
  if (text === '') return { ok: true, paid: 0, empty: true };
  if (!/^\d+(\.\d+)?$/.test(text)) return { ok: false, reason: 'invalid', paid: 0 };
  const paid = Number(text);
  if (!Number.isFinite(paid) || paid < 0) return { ok: false, reason: 'invalid', paid: 0 };
  if (paid > cap) return { ok: false, reason: 'exceeds', paid, total: cap };
  return { ok: true, paid, empty: false };
}

export function walkInDebt(total, paid) {
  const bill = Math.max(0, Number(total) || 0);
  const received = Math.max(0, Number(paid) || 0);
  return Math.max(0, bill - received);
}

export function clampWalkInPaidInput(raw, total) {
  const parsed = parseWalkInPaidAmount(raw, total);
  if (parsed.ok) return parsed.empty ? '' : String(parsed.paid);
  if (parsed.reason === 'exceeds') return String(Math.max(0, Number(total) || 0));
  return '';
}
