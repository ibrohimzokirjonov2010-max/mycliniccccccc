import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('language switcher lists Uzbek, Russian, and English', () => {
  const src = readFileSync(new URL('./LanguageContext.jsx', import.meta.url), 'utf8');
  assert.match(src, /code: 'uz'/);
  assert.match(src, /code: 'ru'/);
  assert.match(src, /code: 'en'/);
  assert.match(src, /app_language/);
});
