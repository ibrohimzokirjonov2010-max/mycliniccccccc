/**
 * "14 kunlik bepul sinov uchun karta biriktirish" sozlamalari.
 *
 * VITE_CARD_BINDING_REQUIRED=1  -> /register (Klinika Admin) oqimida karta qadami MAJBURIY.
 * Default: o'chiq (eski ro'yxatdan o'tish ishlayveradi). Click kalitlari (server env) qo'yilmaguncha yoqmang:
 * kalitlarsiz oqim TEST REJIMda (mock token, haqiqiy yechish yo'q) ishlaydi.
 * `/register?card_demo=1` — flagni yoqmasdan oqimni ko'rish uchun (faqat server TEST REJIMda bo'lsa ishlaydi).
 */
import { translate } from '../i18n/translate.js';

export const CARD_BINDING_REQUIRED = ['1', 'true', 'yes'].includes(String(import.meta.env.VITE_CARD_BINDING_REQUIRED || '').toLowerCase());

/** Rozilik matni versiyasi: matn o'zgarsa versiyani ham oshiring (DB'da consent_version sifatida saqlanadi). */
export const CONSENT_VERSION = 'v2-2026-10';

export function consentShortText() {
  return translate('remaining.legalChrome.consentShort');
}

export const CONSENT_TEXT = {
  toString() { return consentShortText(); },
  valueOf() { return consentShortText(); },
};

/** Rozilik matni summa va sana bilan: "... DD.MM.YYYY dan har oy 99 000 so'm ...". */
export function consentText({ amountText, dateText, trialDays = 14 }) {
  return translate('remaining.legalChrome.consentDated', {
    days: trialDays,
    date: dateText,
    amount: amountText,
  });
}

export const LEGAL_LINKS = { privacy: '/privacy', offer: '/oferta' };

/** TEST REJIMda ishlatiladigan SMS-kod (faqat mock). */
export const MOCK_SMS_CODE = '123456';
