/**
 * One clinic window for settings, the public page, the calendar, and the
 * booking guard. Nothing stored means Du–Sha 09:00–18:00. A saved
 * calendar_start_hour / calendar_end_hour wins over the free-text
 * working_hours string, and saving either side writes both.
 */
export const DEFAULT_WORK_START_HOUR = 9;
export const DEFAULT_WORK_END_HOUR = 18;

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

/** "Du–Sha: 09:00–18:00". Sunday stays closed; the clock is the same Mon–Sat. */
export function formatClinicHoursLabel(start, end) {
  const h = normalizeWorkHours(start, end);
  return `Du–Sha: ${hourLabel(h.start)}–${hourLabel(h.end)}`;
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
  const savedStart = clinic?.calendar_start_hour;
  const savedEnd = clinic?.calendar_end_hour;
  const hasSaved = savedStart != null && savedStart !== '' && savedEnd != null && savedEnd !== '';
  if (hasSaved) {
    const hours = normalizeWorkHours(savedStart, savedEnd);
    return { ...hours, label: formatClinicHoursLabel(hours.start, hours.end), source: 'calendar' };
  }
  const parsed = parseHoursText(clinic?.working_hours);
  if (parsed) {
    const hours = normalizeWorkHours(parsed.start, parsed.end);
    return { ...hours, label: formatClinicHoursLabel(hours.start, hours.end), source: 'text' };
  }
  return {
    start: DEFAULT_WORK_START_HOUR,
    end: DEFAULT_WORK_END_HOUR,
    label: formatClinicHoursLabel(DEFAULT_WORK_START_HOUR, DEFAULT_WORK_END_HOUR),
    source: 'default',
  };
}
