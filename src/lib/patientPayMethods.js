/** Patient/clinic CRM payment methods. SaaS Click/Payme billing is separate. */

export const PATIENT_PAY_METHODS = [
  { value: 'Card', label: 'Karta', sub: 'Visa / Mastercard' },
  { value: 'Cash', label: 'Naqd pul' },
];

export const PATIENT_PAY_METHOD_VALUES = PATIENT_PAY_METHODS.map((method) => method.value);

const SELECTABLE = new Set(PATIENT_PAY_METHOD_VALUES);

export function isSelectablePatientPayMethod(method) {
  return SELECTABLE.has(method);
}

export function formatPatientPayMethod(method, language = 'uz') {
  const raw = method == null ? '' : String(method).trim();
  if (!raw) return '—';
  const value = raw.toLowerCase();
  const lang = language === 'ru' || language === 'en' ? language : 'uz';

  if (value === 'cash' || value === 'naqd' || value.includes('naqd') || value.includes('налич')) {
    return lang === 'ru' ? 'Наличные' : lang === 'en' ? 'Cash' : 'Naqd pul';
  }
  if (
    value === 'card'
    || value.includes('karta')
    || value.includes('plastik')
    || value.includes('humo')
    || value.includes('uzcard')
    || value.includes('terminal')
    || value.includes('карт')
  ) {
    return lang === 'ru' ? 'Карта' : lang === 'en' ? 'Card' : 'Karta';
  }
  if (value.includes('click')) return 'Click';
  if (value.includes('payme')) return 'Payme';
  if (
    value === 'transfer'
    || value.includes('transfer')
    || value.includes("o'tkazma")
    || value.includes('otkazma')
    || value.includes('bank')
    || value.includes('перевод')
  ) {
    return lang === 'ru' ? 'Банковский перевод' : lang === 'en' ? 'Bank transfer' : "Bank o'tkazmasi";
  }
  return raw;
}
