import { addDaysKey, parseClinicValue, tashkentToday } from './clinicTime.js';

/** Calendar key for a typed visit date. Date-only values stay date-only. */
export function visitDateKey(value) {
  const parsed = parseClinicValue(value);
  if (!parsed) return '';
  if (parsed.dateOnly) return parsed.dateOnly;
  const iso = parsed.toISOString?.();
  return iso ? iso.slice(0, 10) : '';
}

/**
 * A newly typed visit date must be a real day in a clinic window.
 * 12.02.2000 is rejected. Blank is allowed. Existing stored dates are not checked here.
 */
export function visitDateError(value, today = tashkentToday()) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const key = visitDateKey(raw);
  if (!key) return 'invalid';
  const year = Number(key.slice(0, 4));
  if (!Number.isFinite(year) || year < 2018) return 'range';
  const earliest = addDaysKey(today, -60);
  const latest = addDaysKey(today, 730);
  if (key < earliest || key > latest) return 'range';
  return '';
}

/** Validate only when the user changes the date. An old 12.02.2000 row can still be saved untouched. */
export function newVisitDateError(next, previous, today = tashkentToday()) {
  if (String(next || '').trim() === String(previous || '').trim()) return '';
  return visitDateError(next, today);
}
