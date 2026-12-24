/** Canonical Uzbek weekday shorts used by Desktop and Mobile calendars. */
export const UZ_WEEKDAY_SHORT_MONDAY_FIRST = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

/** Sunday-first, matching Date#getDay(). Thursday is Pa on every screen. */
export const UZ_WEEKDAY_SHORT_SUNDAY_FIRST = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];

export function uzWeekdayShort(date) {
  const day = date instanceof Date ? date.getDay() : Number(date);
  return UZ_WEEKDAY_SHORT_SUNDAY_FIRST[day] || '';
}
