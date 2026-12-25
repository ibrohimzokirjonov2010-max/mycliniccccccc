/** Patient/clinic CRM payment methods. SaaS Click/Payme billing is separate. */

import { translate, currentLanguage } from '../i18n/translate.js';

export const PATIENT_PAY_METHODS = [
  { value: 'Card', label: 'Karta', labelKey: 'payments.methods.Card', sub: 'Visa / Mastercard' }, // i18n-allow: default Uzbek label; UI uses formatPatientPayMethod
  { value: 'Cash', label: 'Naqd pul', labelKey: 'finance.payMethod.cashFull' }, // i18n-allow: default Uzbek label; UI uses formatPatientPayMethod
];

export const PATIENT_PAY_METHOD_VALUES = PATIENT_PAY_METHODS.map((method) => method.value);

const SELECTABLE = new Set(PATIENT_PAY_METHOD_VALUES);

export function isSelectablePatientPayMethod(method) {
  return SELECTABLE.has(method);
}

export function formatPatientPayMethod(method, language = currentLanguage()) {
  const raw = method == null ? '' : String(method).trim();
  if (!raw) return '—';
  const value = raw.toLowerCase();
  const lang = language === 'ru' || language === 'en' ? language : 'uz';

  if (value === 'cash' || value === 'naqd' || value.includes('naqd') || value.includes('налич')) { // i18n-allow: stored method match
    return translate('finance.payMethod.cashFull', undefined, lang);
  }
  if (
    value === 'card'
    || value.includes('karta') // i18n-allow: stored method match
    || value.includes('plastik') // i18n-allow: stored method match
    || value.includes('humo')
    || value.includes('uzcard')
    || value.includes('terminal')
    || value.includes('карт') // i18n-allow: stored method match
  ) {
    return translate('payments.methods.Card', undefined, lang);
  }
  if (value.includes('click')) return 'Click';
  if (value.includes('payme')) return 'Payme';
  if (
    value === 'transfer'
    || value.includes('transfer')
    || value.includes("o'tkazma") // i18n-allow: stored method match
    || value.includes('otkazma') // i18n-allow: stored method match
    || value.includes('bank')
    || value.includes('перевод') // i18n-allow: stored method match
  ) {
    return translate('finance.payMethod.bankTransfer', undefined, lang);
  }
  return raw;
}
