/**
 * One clinic money label. Collapses duplicated suffixes such as "so'muzs".
 */

const APOSTROPHE = /['’ʻʼ`]/g;

function compactSuffix(value) {
  return String(value || '')
    .toLowerCase()
    .replace(APOSTROPHE, '')
    .replace(/[\s\u00a0]/g, '');
}

/** Keep a single currency word. "so'muzs" and "so'm uzs" become "so'm". */
export function collapseCurrencySuffix(suffix = "so'm") {
  const raw = String(suffix ?? '').replace(/\s+/g, ' ').trim();
  if (!raw) return "so'm";
  const compact = compactSuffix(raw);
  const doubled = /(som|sum|сум).*(uzs)|(uzs).*(som|sum|сум)/.test(compact)
    || compact === 'somuzs'
    || compact === 'sumuzs'
    || compact === 'soʻmuzs';
  if (doubled || compact === 'uzs' || compact === 'som' || compact === 'sum') return "so'm";
  if (compact === 'сум') return 'сум';
  return raw;
}

export function formatMoneyDigits(amount) {
  if (amount === null || amount === undefined || amount === '' || Number.isNaN(Number(amount))) return null;
  const n = Math.round(Number(amount));
  const sign = n < 0 ? '-' : '';
  const grouped = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${grouped}`;
}

/** "5000000" → "5 000 000 so'm". Never "so'muzs". */
export function formatClinicMoney(amount, currency = "so'm") {
  const grouped = formatMoneyDigits(amount);
  if (grouped == null) return '—';
  if (currency === '' || currency === null || currency === false) return grouped;
  const suffix = collapseCurrencySuffix(currency);
  return suffix ? `${grouped} ${suffix}` : grouped;
}

export function hasDuplicatedCurrencySuffix(label) {
  const compact = compactSuffix(label);
  return /(som|sum|сум)uzs|uzs(som|sum|сум)|somuzs/.test(compact);
}
