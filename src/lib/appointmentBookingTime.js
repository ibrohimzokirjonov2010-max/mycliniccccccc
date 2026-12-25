/**
 * Appointment booking clock helpers.
 *
 * Quick «Bo'sh vaqtlar» chips stay on the clinic hour grid.
 * Manual VAQT entry accepts 10-minute marks (16:10, 16:20, …) and must
 * never round those values back to the hour.
 *
 * Past-time checks use Asia/Tashkent wall clock, matching the rest of CRM.
 */

import { translate } from './appTranslate.js';

export const PAST_TIME_WARNING = translate('appointments.timePassed');
export const MANUAL_TIME_STEP_MINUTES = 10;
export const TASHKENT_TZ = 'Asia/Tashkent';

const TIME_RE = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/;

export function normalizeToDateOnly(dateStr) {
  if (!dateStr) return '';
  const clean = String(dateStr).split('T')[0];
  if (clean.includes('.')) {
    const [d, m, y] = clean.split('.');
    if (d.length === 4) return `${d}-${m}-${y}`;
    return `${y}-${m}-${d}`;
  }
  return clean;
}

/** Pad a typed clock such as 16:7 or 9:10 into HH:MM when it can be read. */
export function coerceTypedAppointmentTime(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const direct = normalizeAppointmentTime(raw);
  if (direct) return direct;
  const loose = /^(\d{1,2}):(\d{1,2})$/.exec(raw);
  if (loose) return normalizeAppointmentTime(`${loose[1]}:${String(loose[2]).padStart(2, '0')}`);
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 3) return normalizeAppointmentTime(`${digits.slice(0, 1)}:${digits.slice(1)}`);
  if (digits.length === 4) return normalizeAppointmentTime(`${digits.slice(0, 2)}:${digits.slice(2)}`);
  return '';
}

/** HH:MM from a clock string. Empty when the value cannot be read. */
export function normalizeAppointmentTime(value) {
  const match = TIME_RE.exec(String(value ?? '').trim());
  if (!match) return '';
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return '';
  if (hour > 23 || minute > 59) return '';
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function isTenMinuteAppointmentTime(value) {
  const time = normalizeAppointmentTime(value);
  if (!time) return false;
  return Number(time.slice(3, 5)) % MANUAL_TIME_STEP_MINUTES === 0;
}

/**
 * Snap a typed clock to the nearest 10-minute mark.
 * 16:10 stays 16:10. 16:07 becomes 16:10. Never collapses 16:10 to 16:00.
 */
export function snapAppointmentTimeToTenMinutes(value) {
  const time = normalizeAppointmentTime(value);
  if (!time) return '';
  const hour = Number(time.slice(0, 2));
  const minute = Number(time.slice(3, 5));
  const snapped = Math.round(minute / MANUAL_TIME_STEP_MINUTES) * MANUAL_TIME_STEP_MINUTES;
  if (snapped === 60) {
    const nextHour = (hour + 1) % 24;
    return `${String(nextHour).padStart(2, '0')}:00`;
  }
  return `${String(hour).padStart(2, '0')}:${String(snapped).padStart(2, '0')}`;
}

/** Write path: keep HH:MM, including 10-minute values such as 16:10. */
export function formatAppointmentTimeForWrite(value) {
  return normalizeAppointmentTime(value) || String(value || '').slice(0, 5);
}

export function getEffectiveMinutes(timeStr) {
  const time = normalizeAppointmentTime(timeStr) || String(timeStr || '');
  if (!time) return 0;
  const [h, m] = time.split(':').map(Number);
  const effH = h < 7 ? h + 24 : h;
  return effH * 60 + (m || 0);
}

export function tashkentNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TASHKENT_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type)?.value || '00';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    hours: Number(get('hour')) % 24,
    minutes: Number(get('minute')),
  };
}

export function tashkentToday(now = new Date()) {
  return tashkentNow(now).date;
}

export function addDaysStr(dateStr, n) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Number(n || 0)));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function weekdayOfDateStr(dateStr) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
}

export function tashkentNowMinutes(now = new Date()) {
  const t = tashkentNow(now);
  return getEffectiveMinutes(`${String(t.hours).padStart(2, '0')}:${String(t.minutes).padStart(2, '0')}`);
}

/** True when date+time is already in the past relative to Tashkent now. */
export function isAppointmentTimePast(slotTime, dateStr, now = new Date()) {
  const selected = normalizeToDateOnly(dateStr);
  if (!selected) return false;
  const todayStr = tashkentToday(now);
  if (selected < todayStr) return true;
  if (selected > todayStr) return false;
  const time = normalizeAppointmentTime(slotTime);
  if (!time) return false;
  return getEffectiveMinutes(time) <= tashkentNowMinutes(now);
}

export function getNextReasonableSlot(dateStr, now = new Date(), slots = []) {
  const todayStr = tashkentToday(now);
  const selected = normalizeToDateOnly(dateStr) || todayStr;
  if (selected < todayStr) return null;
  if (selected > todayStr) return slots[0] || null;
  const nowMins = tashkentNowMinutes(now);
  const next = slots.find((sl) => getEffectiveMinutes(sl) > nowMins);
  return next || null;
}

/**
 * New appointments cannot be saved in the past.
 * Editing a historical visit may keep the original past date+time so
 * status / notes / services can still be updated. Changing that visit
 * onto a different past slot is blocked.
 */
export function shouldBlockPastAppointmentSave({
  isEdit = false,
  date,
  time,
  originalDate,
  originalTime,
  now = new Date(),
} = {}) {
  if (!isAppointmentTimePast(time, date, now)) return false;
  if (!isEdit) return true;
  const sameDate = normalizeToDateOnly(date) === normalizeToDateOnly(originalDate);
  const sameTime = normalizeAppointmentTime(time) === normalizeAppointmentTime(originalTime);
  return !(sameDate && sameTime);
}

export function pastTimeDecision({
  date,
  time,
  now = new Date(),
  isEdit = false,
  originalDate,
  originalTime,
} = {}) {
  const blocked = shouldBlockPastAppointmentSave({
    isEdit,
    date,
    time,
    originalDate,
    originalTime,
    now,
  });
  return {
    past: isAppointmentTimePast(time, date, now),
    blocked,
    warning: blocked ? PAST_TIME_WARNING : '',
  };
}

/** 10-minute manual options inside the clinic window. Grid chips stay hourly. */
export function buildManualTenMinuteSlots(startHour, endHour) {
  let start = Number.parseInt(startHour, 10);
  let end = Number.parseInt(endHour, 10);
  if (!Number.isFinite(start) || start < 0 || start > 23) start = 9;
  if (!Number.isFinite(end) || end < 1 || end > 24) end = 18;
  if (end <= start) end = Math.min(24, start + 1);
  const slots = [];
  const lastMinute = end === 24 ? 24 * 60 : end * 60;
  for (let mins = start * 60; mins < lastMinute; mins += MANUAL_TIME_STEP_MINUTES) {
    const hour = Math.floor(mins / 60);
    const minute = mins % 60;
    if (hour >= 24) break;
    slots.push(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
  }
  if (end === 24) {
    if (!slots.includes('23:30')) slots.push('23:30');
    if (!slots.includes('00:00')) slots.push('00:00');
  }
  return slots;
}
