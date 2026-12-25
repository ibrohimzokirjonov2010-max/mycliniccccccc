import { translate } from './appTranslate.js';

export const UZ_CITIES = [
  'Toshkent sh.', // i18n-allow: proper name
  'Toshkent vil.', // i18n-allow: proper name
  'Andijon', // i18n-allow: proper name
  'Buxoro', // i18n-allow: proper name
  "Farg'ona", // i18n-allow: proper name
  'Jizzax', // i18n-allow: proper name
  'Xorazm', // i18n-allow: proper name
  'Namangan', // i18n-allow: proper name
  'Navoiy', // i18n-allow: proper name
  'Qashqadaryo', // i18n-allow: proper name
  "Qoraqalpog'iston R.", // i18n-allow: proper name
  'Samarqand', // i18n-allow: proper name
  'Sirdaryo', // i18n-allow: proper name
  'Surxondaryo', // i18n-allow: proper name
];

const CITY_LABEL_KEYS = {
  'Toshkent sh.': 'remaining.lib.cityTashkentCity',
  'Toshkent vil.': 'remaining.lib.cityTashkentRegion',
  Andijon: 'remaining.lib.cityAndijan',
  Buxoro: 'remaining.lib.cityBukhara',
  "Farg'ona": 'remaining.lib.cityFergana', // i18n-allow: proper name
  Jizzax: 'remaining.lib.cityJizzakh',
  Xorazm: 'remaining.lib.cityKhorezm',
  Namangan: 'remaining.lib.cityNamangan',
  Navoiy: 'remaining.lib.cityNavoi',
  Qashqadaryo: 'remaining.lib.cityKashkadarya',
  "Qoraqalpog'iston R.": 'remaining.lib.cityKarakalpakstan', // i18n-allow: proper name
  Samarqand: 'remaining.lib.citySamarkand',
  Sirdaryo: 'remaining.lib.citySyrdarya',
  Surxondaryo: 'remaining.lib.citySurkhandarya',
};

/** Display label for a stored city value. The stored value itself stays unchanged. */
export function uzCityLabel(city, language) {
  const stored = String(city || '');
  const key = CITY_LABEL_KEYS[stored];
  return key ? translate(key, undefined, language) : stored;
}
