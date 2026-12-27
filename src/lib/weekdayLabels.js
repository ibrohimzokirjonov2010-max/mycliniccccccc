/** Canonical Uzbek weekday shorts used by Desktop and Mobile calendars. */
export const UZ_WEEKDAY_SHORT_MONDAY_FIRST = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

/** Sunday-first, matching Date#getDay(). Thursday is Pa on every screen. */
export const UZ_WEEKDAY_SHORT_SUNDAY_FIRST = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];

const SHORT_MONDAY_FIRST = {
  uz: UZ_WEEKDAY_SHORT_MONDAY_FIRST,
  ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
};

const FULL_SUNDAY_FIRST = {
  uz: ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'],
  ru: ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

function langOf(language) {
  return language === 'ru' || language === 'en' ? language : 'uz';
}

export function weekdayShortMondayFirst(language = 'uz') {
  return SHORT_MONDAY_FIRST[langOf(language)];
}

export function weekdayShortSundayFirst(language = 'uz') {
  const monday = weekdayShortMondayFirst(language);
  return [monday[6], ...monday.slice(0, 6)];
}

export function weekdayFullSundayFirst(language = 'uz') {
  return FULL_SUNDAY_FIRST[langOf(language)];
}

export function weekdayFullMondayFirst(language = 'uz') {
  const sunday = weekdayFullSundayFirst(language);
  return [...sunday.slice(1), sunday[0]];
}

export function uzWeekdayShort(date) {
  const day = date instanceof Date ? date.getDay() : Number(date);
  return UZ_WEEKDAY_SHORT_SUNDAY_FIRST[day] || '';
}

export function weekdayShort(date, language = 'uz') {
  const day = date instanceof Date ? date.getDay() : Number(date);
  return weekdayShortSundayFirst(language)[day] || '';
}

const CALENDAR_MONTHS = {
  uz: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

/** Monday-first clinic calendars for uz, ru, and en. */
export function calendarWeekStartsOn() {
  return 1;
}

export function calendarMonthNames(language = 'uz') {
  return CALENDAR_MONTHS[langOf(language)];
}

export function calendarCaption(date, language = 'uz') {
  const value = date instanceof Date ? date : new Date(date);
  const months = calendarMonthNames(language);
  return `${months[value.getMonth()]} ${value.getFullYear()}`;
}

export function calendarWeekdayName(date, language = 'uz') {
  const value = date instanceof Date ? date : new Date(date);
  return weekdayShort(value, language);
}

export function weekdayFull(date, language = 'uz') {
  const day = date instanceof Date ? date.getDay() : Number(date);
  return weekdayFullSundayFirst(language)[day] || '';
}
