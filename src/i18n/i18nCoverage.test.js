import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import uz from './translations/uz.json' with { type: 'json' };
import ru from './translations/ru.json' with { type: 'json' };
import en from './translations/en.json' with { type: 'json' };

function flatten(obj, prefix = '') {
  const out = {};
  for (const [key, value] of Object.entries(obj || {})) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) Object.assign(out, flatten(value, path));
    else out[path] = value;
  }
  return out;
}

const MAIN_SCREENS = [
  '../pages/MobileDashboardV2.jsx',
  '../pages/MobileAppointmentsV2.jsx',
  '../pages/MobileSettings.jsx',
  '../pages/MobilePatientsV2.jsx',
  '../components/layout/NativeMobileLayout.jsx',
  '../components/appointments/DayStageCard.jsx',
];

const CEO_UZBEK = [
  "Bo'sh vaqt",
  "Uchrashuv qo'shish",
  "Bemor yoki xizmat bo'yicha qidirish...",
  'Bosh sahifa',
  'Rasm yuklash',
  'Profil & Xavfsizlik',
  "TO'LIQ ISM",
  'YANGI PAROL',
  'Mening ish vaqtlarim',
  'Interfeys tilini tanlang',
  'Profil va parolni saqlash',
];

test('every translation key exists in Uzbek, Russian, and English', () => {
  const flats = { uz: flatten(uz), ru: flatten(ru), en: flatten(en) };
  const allKeys = [...new Set([...Object.keys(flats.uz), ...Object.keys(flats.ru), ...Object.keys(flats.en)])];
  for (const lang of ['uz', 'ru', 'en']) {
    const missing = allKeys.filter((key) => !(key in flats[lang]));
    assert.deepEqual(missing, [], `${lang} is missing keys`);
  }
});

test('Russian dictionary does not keep CEO-reported Uzbek UI labels', () => {
  const ruFlat = flatten(ru);
  const leftovers = Object.entries(ruFlat).filter(([, value]) => (
    typeof value === 'string' && CEO_UZBEK.includes(value)
  ));
  assert.deepEqual(leftovers, []);
});

test('mobile settings add-staff chip is translated', () => {
  const mobile = readFileSync(new URL('../pages/MobileSettings.jsx', import.meta.url), 'utf8');
  assert.equal(mobile.includes('+ Yangi'), false);
  assert.match(mobile, /settings\.addStaffShort/);
  assert.equal(uz.settings.addStaffShort, '+ Yangi');
  assert.equal(ru.settings.addStaffShort, '+ Новый');
  assert.equal(en.settings.addStaffShort, '+ New');
  assert.equal(ru.signup.google, 'Продолжить с Google');
  assert.equal(en.signup.google, 'Continue with Google');
});

test('main mobile screens no longer hard-code the CEO Uzbek labels', () => {
  for (const rel of MAIN_SCREENS) {
    const src = readFileSync(new URL(rel, import.meta.url), 'utf8');
    for (const phrase of CEO_UZBEK) {
      assert.equal(src.includes(phrase), false, `${rel} still contains ${phrase}`);
    }
  }
});

test('calendar weekdays follow the selected language', async () => {
  const { weekdayShortSundayFirst, weekdayFullSundayFirst } = await import('../lib/weekdayLabels.js');
  assert.deepEqual(weekdayShortSundayFirst('uz'), ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh']);
  assert.deepEqual(weekdayShortSundayFirst('ru'), ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']);
  assert.deepEqual(weekdayShortSundayFirst('en'), ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  assert.equal(weekdayFullSundayFirst('ru')[5], 'Пятница');
  assert.equal(weekdayFullSundayFirst('en')[5], 'Friday');
});

function placeholders(value) {
  return [...String(value).matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((match) => match[1]).sort();
}

test('ru and en keep the same placeholders as uz and no empty count units', () => {
  const flats = { uz: flatten(uz), ru: flatten(ru), en: flatten(en) };
  const problems = [];
  for (const [key, value] of Object.entries(flats.uz)) {
    if (typeof value !== 'string') continue;
    for (const lang of ['ru', 'en']) {
      const other = flats[lang][key];
      if (typeof other !== 'string') {
        problems.push(`${lang} ${key} is not a string`);
        continue;
      }
      if (value.trim() && !other.trim()) problems.push(`${lang} ${key} is empty`);
      if (placeholders(value).join() !== placeholders(other).join()) {
        problems.push(`${lang} ${key} placeholders ${placeholders(other)} != ${placeholders(value)}`);
      }
    }
  }
  assert.deepEqual(problems, []);
  assert.equal(ru.technicians.smsModal.subtitle, 'Автоматическое уведомление через Telegram');
  assert.notEqual(en.common.countUnit, 'leads');
  assert.equal(uz.appointments.doctorDayOff, 'dam');
  assert.equal(ru.appointments.doctorDayOff, 'выходной');
  assert.equal(en.appointments.doctorDayOff, 'day off');
  assert.equal(uz.appointments.noDoctorsWorking, "Bu sanada ishlayotgan shifokor yo'q");
  assert.equal(ru.appointments.noDoctorsWorking, 'В этот день нет работающих врачей');
  assert.equal(en.appointments.noDoctorsWorking, 'No doctors are working on this date');
});

const BRAND_OR_SHARED = [
  /evrodent/i,
  /^dental klinika$/i,
  /klinika\.uz/i,
];

const UZBEK_MARK = /[ogOG]['’‘`ʻʼ]|\b(?:tanlangan|bemor\w*|shifokor\w*|saqlash|saqlandi|saqlanmadi|xizmat\w*|uchrashuv\w*|qabul\w*|xodim\w*|parol\w*|sozlama\w*|yuklash|bekor|qidirish|iltimos|tanlang|kiritish|yangilash|davolash|muolaja\w*|chegirma|hisobot\w*|bugungi|ertaga|barcha|filial\w*|tushum|dam|so['’‘`ʻʼ]?m)\b/i;

function isBrandValue(value) {
  return BRAND_OR_SHARED.some((pattern) => pattern.test(String(value || '')));
}

function looksUzbekValue(value) {
  const text = String(value || '');
  if (!text || isBrandValue(text)) return false;
  return UZBEK_MARK.test(text);
}

test('ru and en do not copy non-brand Uzbek dictionary values', () => {
  const flats = { uz: flatten(uz), ru: flatten(ru), en: flatten(en) };
  const copied = [];
  for (const [key, value] of Object.entries(flats.uz)) {
    if (typeof value !== 'string') continue;
    for (const lang of ['ru', 'en']) {
      const other = flats[lang][key];
      if (typeof other !== 'string') continue;
      if (looksUzbekValue(other)) copied.push(`${lang} ${key} keeps Uzbek: ${other}`);
      else if (other === value && looksUzbekValue(value)) copied.push(`${lang} ${key} = ${value}`);
    }
  }
  assert.deepEqual(copied, []);
  assert.equal(en.common.selected, 'Selected');
  assert.equal(ru.common.selected, 'Выбрано');
});

test('aria-label and title never render a raw translation key', () => {
  const flats = { uz: flatten(uz), ru: flatten(ru), en: flatten(en) };
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(jsx|js)$/.test(name) && !name.endsWith('.test.js')) files.push(path);
    }
  };
  walk(root);
  const attr = /(?:aria-label|ariaLabel|title)=\{t\(\s*['"]([^'"]+)['"]/g;
  const bad = [];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    for (const match of src.matchAll(attr)) {
      const key = match[1];
      for (const lang of ['uz', 'ru', 'en']) {
        const value = flats[lang][key];
        if (typeof value !== 'string' || value === key) {
          bad.push(`${file.slice(root.length + 1)} ${lang} ${key}`);
        }
      }
    }
  }
  assert.deepEqual(bad, []);
  assert.equal(flats.ru['patients.quick.title'], 'Быстрое добавление пациента');
  assert.equal(flats.en['patients.quick.title'], 'Quick add patient');
  const mobilePatients = readFileSync(new URL('../pages/MobilePatientsV2.jsx', import.meta.url), 'utf8');
  assert.match(mobilePatients, /aria-label=\{t\('patients\.quick\.title'\)\}/);
  assert.doesNotMatch(mobilePatients, /aria-label=\{t\('patients\.quick'\)\}/);
});

test('language switcher lists Uzbek, Russian, and English', () => {
  const src = readFileSync(new URL('./LanguageContext.jsx', import.meta.url), 'utf8');
  assert.match(src, /code: 'uz'/);
  assert.match(src, /code: 'ru'/);
  assert.match(src, /code: 'en'/);
  assert.match(src, /app_language/);
  const storage = readFileSync(new URL('./languageStorage.js', import.meta.url), 'utf8');
  assert.match(storage, /LANGUAGE_STORAGE_KEY = 'app_language'/);
});
