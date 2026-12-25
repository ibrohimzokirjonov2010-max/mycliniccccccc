/**
 * Landing sahifasi uchun TARIF, NARX va KONTAKT sozlamalari — yagona joy.
 *
 * Narxlar va tarif nomlari foydalanuvchi (Ibrohim) tasdiqlagan marketing ma'lumoti;
 * ilovadagi katalog (src/utils/superAdminBilling.js → LEGACY_FEES / LANDING_TARIFFS)
 * bilan bir xil: Basic 99 000, Pro 189 000, Premium 349 000 so'm / oy.
 * Narxni o'zgartirish kerak bo'lsa — faqat shu faylni tahrirlang.
 */
import { supportContacts } from '@/lib/clinicExpiry';
import { translate } from '@/i18n/translate';

const support = supportContacts();

/** "Sotib olish" va bog'lanish: ilovadagi mavjud qo'llab-quvvatlash kontakti (clinicExpiry.supportContacts). */
export const LANDING_CONTACT = {
  telegramUrl: support.url,
  phone: support.phone,
  brand: 'EvroDent',
};

/** Bepul sinov kunlari (superAdminBilling.normalizeClinicBilling → 14 kun). */
export const TRIAL_DAYS = 14;

/** Yillik to'lov: 12 oy o'rniga 10 oy (2 oy bepul) — superAdminBilling.PLAN_MAPPING_NOTE. */
export const ANNUAL_PAID_MONTHS = 10;
export const ANNUAL_FREE_MONTHS = 2;

function feature(icon, key) {
  return {
    icon,
    get text() { return translate(key); },
  };
}

export const PRICING_HEADER = {
  get titleLead() { return translate('remaining.register.pricingLead'); },
  get titleAccent() { return translate('remaining.register.pricingAccent'); },
  get trialBadge() { return translate('remaining.register.pricingTrial', { days: TRIAL_DAYS }); },
  get annualBadge() { return translate('remaining.register.pricingAnnual', { months: ANNUAL_FREE_MONTHS }); },
  get cta() { return translate('remaining.register.pricingCta'); },
  get currency() { return translate('remaining.register.pricingCurrency'); },
};

/** icon — lucide-react nomi (PricingSection.jsx ichidagi ICONS xaritasi). */
export const LANDING_PLANS = [
  {
    id: 'basic',
    name: 'Basic',
    get tagline() { return translate('remaining.register.basicTagline'); },
    priceUzs: 99000,
    popular: false,
    featuresIntro: null,
    features: [
      feature('calendar', 'remaining.register.basicF1'),
      feature('users', 'remaining.register.basicF2'),
      feature('history', 'remaining.register.basicF3'),
      feature('clipboard', 'remaining.register.basicF4'),
      feature('wallet', 'remaining.register.basicF5'),
      feature('tags', 'remaining.register.basicF6'),
      feature('phone', 'remaining.register.basicF7'),
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    get tagline() { return translate('remaining.register.proTagline'); },
    priceUzs: 189000,
    popular: true,
    get featuresIntro() { return translate('remaining.register.basicAll'); },
    features: [
      feature('implant', 'remaining.register.proF1'),
      feature('staff', 'remaining.register.proF2'),
      feature('package', 'remaining.register.proF3'),
      feature('leads', 'remaining.register.proF4'),
      feature('target', 'remaining.register.proF5'),
      feature('key', 'remaining.register.proF6'),
    ],
  },
  {
    id: 'premium',
    name: 'Premium',
    get tagline() { return translate('remaining.register.premiumTagline'); },
    priceUzs: 349000,
    popular: false,
    get featuresIntro() { return translate('remaining.register.proAll'); },
    features: [
      feature('headset', 'remaining.register.premiumF1'),
      feature('transfer', 'remaining.register.premiumF2'),
      feature('training', 'remaining.register.premiumF3'),
      feature('sliders', 'remaining.register.premiumF4'),
    ],
  },
];

/** 1 000 000 → "1 000 000" (qattiq bo'shliq bilan, qator buzilmasin). */
export function formatSoom(value) {
  const amount = Math.round(Number(value) || 0);
  return amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
}

export function annualPrice(plan) {
  return plan.priceUzs * ANNUAL_PAID_MONTHS;
}

/** Registratsiya sahifasi: tanlangan tarifda 14 kunlik sinov ochiladi. */
export function registerPath(planId) {
  return planId ? `/register?plan=${encodeURIComponent(planId)}&from=landing` : '/register?from=landing';
}

/** "Sotib olish": Telegram orqali (oldindan yozilgan matn bilan). */
export function buyUrl(plan) {
  const text = translate('remaining.register.buyTelegram', {
    plan: plan.name,
    price: formatSoom(plan.priceUzs).replace(/\u00A0/g, ' '),
  });
  const sep = LANDING_CONTACT.telegramUrl.includes('?') ? '&' : '?';
  return `${LANDING_CONTACT.telegramUrl}${sep}text=${encodeURIComponent(text)}`;
}

export function phoneHref() {
  return `tel:${LANDING_CONTACT.phone}`;
}

export function phoneLabel() {
  const d = String(LANDING_CONTACT.phone || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('998')) {
    return `+998 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10, 12)}`;
  }
  return LANDING_CONTACT.phone;
}
