import { phoneHasLetters } from '../lib/phoneNumber.js';
import { signupPasswordRejected, signupPhoneRejected, signupUsernameProblem } from '../lib/signupAccount.js';
import { UZ_CITIES } from '../lib/uzCities.js';
import { translate } from '../i18n/translate.js';

export const CITIES = UZ_CITIES;
export const SPECIALTIES = [
  'terapevt', // i18n-allow: stored specialty value
  'ortoped', // i18n-allow: stored specialty value
  'ortodont', // i18n-allow: stored specialty value
  'jarroh', // i18n-allow: stored specialty value
  'implantolog', // i18n-allow: stored specialty value
  'bolalar stomatologi', // i18n-allow: stored specialty value
  'gigienist', // i18n-allow: stored specialty value
  'boshqa', // i18n-allow: stored specialty value
];

export const SPECIALTY_LABEL_KEYS = {
  terapevt: 'remaining.signup.specTherapist',
  ortoped: 'remaining.signup.specOrtho',
  ortodont: 'remaining.signup.specOrthodont',
  jarroh: 'remaining.signup.specSurgeon',
  implantolog: 'remaining.signup.specImplant',
  'bolalar stomatologi': 'remaining.signup.specPediatric', // i18n-allow: stored specialty value
  gigienist: 'remaining.signup.specHygienist',
  boshqa: 'remaining.signup.specOther',
};

export function specialtyLabel(value) {
  const key = SPECIALTY_LABEL_KEYS[value];
  return key ? translate(key) : value;
}

export function phoneDigits(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('998')) digits = digits.slice(3);
  return digits.slice(0, 9);
}

export function formatPhone(value) {
  const d = phoneDigits(value);
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  return parts.join(' ');
}

export function phoneError(value) {
  if (phoneHasLetters(value)) return translate('remaining.signup.phoneNine');
  const digits = phoneDigits(value);
  const international = digits.length === 9 ? `+998${digits}` : `+${digits}`;
  return signupPhoneRejected(international) ? translate('remaining.signup.phoneNine') : '';
}

export function nameError(value, label = translate('signup.fullName')) {
  const text = String(value || '').trim();
  if (text.length < 2 || text.length > 60) return translate('remaining.signup.nameLength', { label });
  return '';
}

export function clinicNameError(value) {
  const text = String(value || '').trim();
  if (text.length < 2 || text.length > 80) return translate('remaining.signup.clinicNameLength');
  return '';
}

export function usernameError(value) {
  const problem = signupUsernameProblem(value);
  if (problem === 'reserved') return translate('remaining.signup.usernameReserved');
  if (problem === 'format') return translate('remaining.signup.loginFormat');
  return '';
}

export function passwordError(value) {
  if (!signupPasswordRejected(value)) return '';
  const text = String(value ?? '');
  if (text.length < 8) return translate('remaining.signup.min8');
  if (text.length > 72) return translate('remaining.signup.passwordMax');
  return translate('remaining.signup.minDigit');
}

export function passwordRules(value) {
  const text = String(value ?? '');
  return {
    length: text.length >= 8 && text.length <= 72,
    digit: /\d/.test(text),
  };
}

export function luhnOk(digits) {
  const s = String(digits || '').replace(/\D/g, '');
  if (!/^\d{16}$/.test(s)) return false;
  let sum = 0;
  let alt = false;
  for (let i = s.length - 1; i >= 0; i -= 1) {
    let n = Number(s[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function cardNumberError(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (!/^\d{16}$/.test(digits)) return translate('remaining.signup.card16');
  if (!luhnOk(digits)) return translate('remaining.signup.cardInvalid');
  if (!/^(8600|9860)/.test(digits)) return translate('remaining.signup.uzcardOrHumo');
  return '';
}

export function expiryError(value, now = new Date()) {
  const match = /^(\d{2})\/(\d{2})$/.exec(String(value || ''));
  if (!match) return translate('remaining.signup.expiryFormat');
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return translate('remaining.signup.expiryFormat');
  const tashkent = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit' }).format(now);
  const [y, m] = tashkent.split('-').map(Number);
  if (year < y || (year === y && month < m)) return translate('remaining.signup.cardExpired');
  return '';
}

export function smsError(value) {
  return /^\d{6}$/.test(String(value || '')) ? '' : translate('remaining.signup.smsSix');
}

export function ownerErrors(form, options = {}) {
  const errors = {};
  const clinic = clinicNameError(form.clinicName);
  const person = nameError(form.name);
  const phone = phoneError(form.phone);
  const username = usernameError(form.username);
  const password = passwordError(form.password);
  if (clinic) errors.clinicName = clinic;
  if (person) errors.name = person;
  if (phone) errors.phone = phone;
  if (form.city && !CITIES.includes(form.city)) errors.city = translate('remaining.signup.pickCity');
  if (!options.google && username) errors.username = username;
  if (!options.google && password) errors.password = password;
  if (!form.consent) errors.consent = translate('remaining.signup.consentNeeded');
  return errors;
}

export function doctorErrors(form) {
  const errors = {};
  if (!String(form.clinicId || '').trim()) errors.clinicId = translate('signup.clinicMissing');
  const person = nameError(form.name);
  const phone = phoneError(form.phone);
  const username = usernameError(form.username);
  const password = passwordError(form.password);
  if (person) errors.name = person;
  if (phone) errors.phone = phone;
  if (!form.specialty || !SPECIALTIES.includes(form.specialty)) errors.specialty = translate('remaining.signup.pickSpecialty');
  if (form.specialty === 'boshqa' && String(form.specialtyOther || '').trim().length < 2) errors.specialtyOther = translate('remaining.signup.writeSpecialty');
  if (username) errors.username = username;
  if (password) errors.password = password;
  return errors;
}

export function loginErrors(form) {
  const errors = {};
  const fail = translate('remaining.signup.loginFail');
  if (!String(form.clinicId || '').trim()) errors.clinicId = fail;
  if (!String(form.username || '').trim()) errors.username = fail;
  if (!String(form.password || '')) errors.password = fail;
  return errors;
}

export function loginFailMessage() {
  return translate('remaining.signup.loginFail');
}

export function resetFailMessage() {
  return translate('remaining.signup.resetFail');
}

export const LOGIN_FAIL = {
  toString() { return loginFailMessage(); },
  valueOf() { return loginFailMessage(); },
};
export const RESET_FAIL = {
  toString() { return resetFailMessage(); },
  valueOf() { return resetFailMessage(); },
};

export function money(amount) {
  return String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function trialUntil(now = new Date()) {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  const [y, m, d] = day.split('-').map(Number);
  const end = new Date(Date.UTC(y, m - 1, d + 14));
  const dd = String(end.getUTCDate()).padStart(2, '0');
  const mo = String(end.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}.${mo}.${end.getUTCFullYear()}`;
}

function planFeatures(keys) {
  return keys.map((key) => translate(key));
}

export const PLANS = [
  {
    id: 'basic',
    name: 'Basic',
    get blurb() { return translate('remaining.signup.planBasicBlurb'); },
    price: 99000,
    get features() {
      return planFeatures([
        'remaining.signup.planBasicF1',
        'remaining.signup.planBasicF2',
        'remaining.signup.planBasicF3',
      ]);
    },
  },
  {
    id: 'pro',
    name: 'Pro',
    get blurb() { return translate('remaining.signup.planProBlurb'); },
    price: 189000,
    popular: true,
    get intro() { return translate('remaining.signup.planProIntro'); },
    get features() {
      return planFeatures([
        'remaining.signup.planProF1',
        'remaining.signup.planProF2',
        'remaining.signup.planProF3',
      ]);
    },
  },
  {
    id: 'premium',
    name: 'Premium',
    get blurb() { return translate('remaining.signup.planPremiumBlurb'); },
    price: 349000,
    get intro() { return translate('remaining.signup.planPremiumIntro'); },
    get features() {
      return planFeatures([
        'remaining.signup.planPremiumF1',
        'remaining.signup.planPremiumF2',
        'remaining.signup.planPremiumF3',
      ]);
    },
  },
];

export function planById(id) {
  return PLANS.find((plan) => plan.id === id) || PLANS[1];
}
