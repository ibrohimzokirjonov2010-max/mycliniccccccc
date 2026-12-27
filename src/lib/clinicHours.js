/**
 * One clinic window for settings, the public page, the calendar, and the
 * booking guard. Nothing stored means Du–Sha 09:00–18:00. A saved
 * calendar_start_hour / calendar_end_hour wins over the free-text
 * working_hours string, and saving either side writes both.
 * Open weekdays come from working_hours. Missing days stay Monday–Saturday.
 */

import {
  DEFAULT_OPEN_DAYS,
  formatPublicWorkingHours,
  parsePublicWorkingHours,
  uniqueSortedDays,
} from './publicWorkingHours.js';

export const DEFAULT_WORK_START_HOUR = 9;
export const DEFAULT_WORK_END_HOUR = 18;
export const DEFAULT_WORK_DAYS = DEFAULT_OPEN_DAYS;

export function normalizeWorkHours(start, end) {
  let s = Number.parseInt(start, 10);
  let e = Number.parseInt(end, 10);
  if (!Number.isFinite(s) || s < 0 || s > 23) s = DEFAULT_WORK_START_HOUR;
  if (!Number.isFinite(e) || e < 1 || e > 24) e = DEFAULT_WORK_END_HOUR;
  if (e <= s) e = Math.min(24, s + 1);
  return { start: s, end: e };
}

/** Hourly slot labels from start to end (end exclusive; 24 keeps legacy 23:30 + 00:00). */
export function buildClinicTimeSlots(start, end) {
  const h = normalizeWorkHours(start, end);
  const slots = [];
  for (let i = h.start; i < h.end; i += 1) slots.push(`${String(i).padStart(2, '0')}:00`);
  if (h.end === 24) slots.push('23:30', '00:00');
  return slots;
}

function hourLabel(hour) {
  const h = Number(hour) === 24 ? 0 : Number(hour);
  return `${String(h).padStart(2, '0')}:00`;
}

function padClock(hour) {
  return hourLabel(hour);
}

/** Open weekday ids 1–7 (Monday–Sunday). Empty or missing storage stays Du–Sha. */
export function resolveClinicOpenDays(clinic) {
  if (Array.isArray(clinic?.days) && clinic.days.length) {
    const days = uniqueSortedDays(clinic.days);
    if (days.length) return days;
  }
  if (Array.isArray(clinic?.workDays) && clinic.workDays.length) {
    const days = uniqueSortedDays(clinic.workDays);
    if (days.length) return days;
  }
  const parsed = parsePublicWorkingHours(clinic?.working_hours);
  const days = uniqueSortedDays(parsed.days);
  return days.length ? days : [...DEFAULT_WORK_DAYS];
}

/** Date#getDay() 0–6 to public weekday id 1–7. */
export function weekdayIdFromJsDay(jsDay) {
  const day = Number(jsDay);
  if (day === 0) return 7;
  if (day >= 1 && day <= 6) return day;
  return null;
}

export function clinicIsOpenOnJsDay(clinic, jsDay) {
  const id = weekdayIdFromJsDay(jsDay);
  if (!id) return true;
  return resolveClinicOpenDays(clinic).includes(id);
}

/** "Du–Sha: 09:00–18:00". Days follow the saved week; the clock is shared. */
export function formatClinicHoursLabel(start, end, days = DEFAULT_WORK_DAYS) {
  const h = normalizeWorkHours(start, end);
  return formatPublicWorkingHours({
    days: uniqueSortedDays(days?.length ? days : DEFAULT_WORK_DAYS),
    open: padClock(h.start),
    close: h.end === 24 ? '00:00' : padClock(h.end),
  });
}

/** Pull a clock range out of a public-page sentence. Returns null when it has none. */
export function parseHoursText(text) {
  const match = /(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})/.exec(String(text || ''));
  if (!match) return null;
  let start = Number(match[1]);
  let end = Number(match[3]);
  if (end === 0) end = 24;
  if (start < 0 || start > 23 || end < 1 || end > 24 || end <= start) return null;
  return { start, end };
}

/**
 * The hours every screen must show.
 * Saved calendar hours win. Otherwise a saved "09:00-18:00" sentence.
 * Otherwise Du–Sha 09:00–18:00. The old 08:00–00:00 default is not a second source.
 */
export function resolveClinicHours(clinic) {
  const days = resolveClinicOpenDays(clinic);
  const savedStart = clinic?.calendar_start_hour;
  const savedEnd = clinic?.calendar_end_hour;
  const hasSaved = savedStart != null && savedStart !== '' && savedEnd != null && savedEnd !== '';
  if (hasSaved) {
    const hours = normalizeWorkHours(savedStart, savedEnd);
    return { ...hours, days, label: formatClinicHoursLabel(hours.start, hours.end, days), source: 'calendar' };
  }
  const parsed = parseHoursText(clinic?.working_hours);
  if (parsed) {
    const hours = normalizeWorkHours(parsed.start, parsed.end);
    return { ...hours, days, label: formatClinicHoursLabel(hours.start, hours.end, days), source: 'text' };
  }
  return {
    start: DEFAULT_WORK_START_HOUR,
    end: DEFAULT_WORK_END_HOUR,
    days,
    label: formatClinicHoursLabel(DEFAULT_WORK_START_HOUR, DEFAULT_WORK_END_HOUR, days),
    source: 'default',
  };
}
