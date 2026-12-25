/**
 * One clinic money label. Collapses duplicated suffixes such as "so'muzs".
 * Display suffix follows the UI language: uz so'm, ru сум, en UZS.
 */
import { currentLanguage } from '../i18n/translate.js';

const APOSTROPHE = /['’ʻʼ`]/g;
const UZ_SUFFIX = "so'm"; // i18n-allow: Uzbek currency suffix

function compactSuffix(value) {
  return String(value || '')
    .toLowerCase()
    .replace(APOSTROPHE, '')
    .replace(/[\s\u00a0]/g, '');
}

function normalizeLanguage(language) {
  return language === 'ru' || language === 'en' ? language : 'uz';
}

/** uz: so'm, ru: сум, en: UZS. */
export function currencySuffix(language = currentLanguage()) {
  const lang = normalizeLanguage(language);
  if (lang === 'ru') return 'сум'; // i18n-allow: Russian currency suffix
  if (lang === 'en') return 'UZS';
  return UZ_SUFFIX;
}

function isClinicCurrencyToken(compact) {
  return compact === 'uzs'
    || compact === 'som'
    || compact === 'sum'
    || compact === 'сум'
    || compact === 'somuzs'
    || compact === 'sumuzs'
    || compact === 'soʻmuzs' // i18n-allow: duplicated suffix detector
    || /(som|sum|сум).*(uzs)|(uzs).*(som|sum|сум)/.test(compact);
}

/**
 * Keep a single currency word.
 * Uzbek stays the previous clinic label: "uzs", "so'muzs", and "so'm uzs" become "so'm".
 * Russian and English rewrite those clinic tokens to сум and UZS.
 */
export function collapseCurrencySuffix(suffix = UZ_SUFFIX, language = currentLanguage()) { // i18n-allow: default stored currency token
  const lang = normalizeLanguage(language);
  const raw = String(suffix ?? '').replace(/\s+/g, ' ').trim();
  if (!raw) return currencySuffix(lang);
  const compact = compactSuffix(raw);
  if (lang === 'uz') {
    const doubled = /(som|sum|сум).*(uzs)|(uzs).*(som|sum|сум)/.test(compact)
      || compact === 'somuzs'
      || compact === 'sumuzs'
      || compact === 'soʻmuzs'; // i18n-allow: duplicated suffix detector
    if (doubled || compact === 'uzs' || compact === 'som' || compact === 'sum') return UZ_SUFFIX;
    if (compact === 'сум') return 'сум'; // i18n-allow: stored Russian currency token
    return raw;
  }
  if (isClinicCurrencyToken(compact)) return currencySuffix(lang);
  return raw;
}

/** A clinic payment above one milliard so'm is a typing error, not a price. */
export const MONEY_ABS_MAX = 1_000_000_000;

export function clampMoney(amount) {
  if (amount === null || amount === undefined || amount === '') return 0;
  const raw = String(amount).replace(/[^\d-]/g, '');
  if (!raw || raw === '-') return 0;
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  const sign = n < 0 ? -1 : 1;
  return sign * Math.min(Math.abs(Math.round(n)), MONEY_ABS_MAX);
}

/** Digits for an input, capped, grouped with spaces. Empty stays empty. */
export function formatMoneyInput(amount) {
  if (amount === '' || amount === null || amount === undefined) return '';
  const n = clampMoney(amount);
  if (n === 0 && !/[1-9]/.test(String(amount))) return '';
  return formatMoneyDigits(n) || '';
}

export function formatMoneyDigits(amount) {
  if (amount === null || amount === undefined || amount === '' || Number.isNaN(Number(amount))) return null;
  const n = Math.round(Number(amount));
  const sign = n < 0 ? '-' : '';
  const grouped = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${grouped}`;
}

/** "5000000" → "5 000 000 so'm" in Uzbek. Never "so'muzs". */
export function formatClinicMoney(amount, currency, language = currentLanguage()) {
  const grouped = formatMoneyDigits(amount);
  if (grouped == null) return '—';
  if (currency === '' || currency === null || currency === false) return grouped;
  const lang = normalizeLanguage(language);
  const suffix = collapseCurrencySuffix(currency ?? currencySuffix(lang), lang);
  return suffix ? `${grouped} ${suffix}` : grouped;
}

export function hasDuplicatedCurrencySuffix(label) {
  const compact = compactSuffix(label);
  return /(som|sum|сум)uzs|uzs(som|sum|сум)|somuzs/.test(compact);
}
