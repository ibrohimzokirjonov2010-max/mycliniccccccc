import { phoneHasLetters } from '../lib/phoneNumber.js';
import { signupPasswordRejected, signupPhoneRejected, signupUsernameProblem } from '../lib/signupAccount.js';
import { UZ_CITIES } from '../lib/uzCities.js';

export const CITIES = UZ_CITIES;
export const SPECIALTIES = [
  'terapevt',
  'ortoped',
  'ortodont',
  'jarroh',
  'implantolog',
  'bolalar stomatologi',
  'gigienist',
  'boshqa',
];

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
  if (phoneHasLetters(value)) return 'Telefon +998 va 9 ta raqam bo‘lishi kerak';
  const digits = phoneDigits(value);
  const international = digits.length === 9 ? `+998${digits}` : `+${digits}`;
  return signupPhoneRejected(international) ? 'Telefon +998 va 9 ta raqam bo‘lishi kerak' : '';
}

export function nameError(value, label = 'Ism familiya') {
  const text = String(value || '').trim();
  if (text.length < 2 || text.length > 60) return `${label} 2–60 belgi`;
  return '';
}

export function clinicNameError(value) {
  const text = String(value || '').trim();
  if (text.length < 2 || text.length > 80) return 'Klinika nomi 2–80 belgi';
  return '';
}

export function usernameError(value) {
  const problem = signupUsernameProblem(value);
  if (problem === 'reserved') return "Bu foydalanuvchi nomini ishlatib bo'lmaydi (admin, root kabi nomlar band). Boshqasini tanlang.";
  if (problem === 'format') return 'Login 3–30 belgi: a–z, 0–9, . va _';
  return '';
}

export function passwordError(value) {
  if (!signupPasswordRejected(value)) return '';
  const text = String(value ?? '');
  if (text.length < 8) return 'Kamida 8 ta belgi';
  if (text.length > 72) return 'Parol 72 belgidan oshmasin';
  return 'Kamida 1 ta raqam';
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
  if (!/^\d{16}$/.test(digits)) return 'Karta raqami 16 ta raqam';
  if (!luhnOk(digits)) return 'Karta raqami noto‘g‘ri';
  if (!/^(8600|9860)/.test(digits)) return 'Uzcard yoki Humo kartasi';
  return '';
}

export function expiryError(value, now = new Date()) {
  const match = /^(\d{2})\/(\d{2})$/.exec(String(value || ''));
  if (!match) return 'Muddat OO/YY';
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return 'Muddat OO/YY';
  const tashkent = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit' }).format(now);
  const [y, m] = tashkent.split('-').map(Number);
  if (year < y || (year === y && month < m)) return 'Karta muddati o‘tgan';
  return '';
}

export function smsError(value) {
  return /^\d{6}$/.test(String(value || '')) ? '' : '6 xonali kod';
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
  if (form.city && !CITIES.includes(form.city)) errors.city = 'Shaharni ro‘yxatdan tanlang';
  if (!options.google && username) errors.username = username;
  if (!options.google && password) errors.password = password;
  if (!form.consent) errors.consent = 'Davom etish uchun rozilik kerak';
  return errors;
}

export function doctorErrors(form) {
  const errors = {};
  if (!String(form.clinicId || '').trim()) errors.clinicId = 'Bunday Klinika ID topilmadi';
  const person = nameError(form.name);
  const phone = phoneError(form.phone);
  const username = usernameError(form.username);
  const password = passwordError(form.password);
  if (person) errors.name = person;
  if (phone) errors.phone = phone;
  if (!form.specialty || !SPECIALTIES.includes(form.specialty)) errors.specialty = 'Mutaxassislikni tanlang';
  if (form.specialty === 'boshqa' && String(form.specialtyOther || '').trim().length < 2) errors.specialtyOther = 'Mutaxassislikni yozing';
  if (username) errors.username = username;
  if (password) errors.password = password;
  return errors;
}

export function loginErrors(form) {
  const errors = {};
  if (!String(form.clinicId || '').trim()) errors.clinicId = 'Klinika ID, login yoki parol noto‘g‘ri';
  if (!String(form.username || '').trim()) errors.username = 'Klinika ID, login yoki parol noto‘g‘ri';
  if (!String(form.password || '')) errors.password = 'Klinika ID, login yoki parol noto‘g‘ri';
  return errors;
}

export const LOGIN_FAIL = 'Klinika ID, login yoki parol noto‘g‘ri';
export const RESET_FAIL = 'Ma’lumotlar topilmadi';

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

export const PLANS = [
  {
    id: 'basic',
    name: 'Basic',
    blurb: 'Kichik kabinet uchun',
    price: 99000,
    features: ['Qabul kalendari va navbat', 'Bemorlar bazasi va tish kartasi', 'Davolash rejalari'],
  },
  {
    id: 'pro',
    name: 'Pro',
    blurb: '2–5 kreslolik klinika',
    price: 189000,
    popular: true,
    intro: "Basic'dagi hamma narsa, hamda:",
    features: ['Xodimlar va shifokor foizlari', 'Ombor va hisobotlar', 'Implantlar bo‘limi'],
  },
  {
    id: 'premium',
    name: 'Premium',
    blurb: 'Katta klinikalar uchun',
    price: 349000,
    intro: "Pro'dagi hamma narsa, hamda:",
    features: ['Filiallar (bir nechta filial)', 'Xodimlarni joyida o‘qitish', 'Klinikaga moslashtirish'],
  },
];

export function planById(id) {
  return PLANS.find((plan) => plan.id === id) || PLANS[1];
}
