/**
 * Staff weekly hours: clock options, midnight end, and who may edit them.
 * Hourly steps match the existing Settings selects (08:00…21:00 before this change).
 */

export const SCHEDULE_DAYS = [
  { dayId: '1', key: 'monday' },
  { dayId: '2', key: 'tuesday' },
  { dayId: '3', key: 'wednesday' },
  { dayId: '4', key: 'thursday' },
  { dayId: '5', key: 'friday' },
  { dayId: '6', key: 'saturday' },
  { dayId: '0', key: 'sunday' },
];

export const DEFAULT_STAFF_SCHEDULE = {
  1: { active: true, start: '09:00', end: '18:00' },
  2: { active: true, start: '09:00', end: '18:00' },
  3: { active: true, start: '09:00', end: '18:00' },
  4: { active: true, start: '09:00', end: '18:00' },
  5: { active: true, start: '09:00', end: '18:00' },
  6: { active: false, start: '09:00', end: '15:00' },
  0: { active: false, start: '09:00', end: '15:00' },
};

function padHour(hour) {
  return `${String(hour).padStart(2, '0')}:00`;
}

/** Start clocks: 00:00 through 23:00, hourly. */
export function scheduleStartOptions(currentValue) {
  const options = [];
  for (let hour = 0; hour < 24; hour += 1) options.push(padHour(hour));
  return withCurrentClock(options, currentValue);
}

/** End clocks: 01:00 through 23:00, then 00:00 meaning midnight. Hourly. */
export function scheduleEndOptions(currentValue) {
  const options = [];
  for (let hour = 1; hour < 24; hour += 1) options.push(padHour(hour));
  options.push('00:00');
  return withCurrentClock(options, currentValue);
}

function withCurrentClock(options, currentValue) {
  const clock = normalizeScheduleClock(currentValue, '');
  if (clock && !options.includes(clock)) return [...options, clock].sort(compareClock);
  return options;
}

function compareClock(a, b) {
  return scheduleMinutes(a) - scheduleMinutes(b);
}

export function normalizeScheduleClock(value, fallback = '09:00') {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
  if (!match) return fallback;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour === 24 && minute === 0) return '00:00';
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return fallback;
  if (!Number.isInteger(minute) || minute < 0 || minute > 59) return fallback;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** Minutes from midnight. 24:00 is 1440. */
export function scheduleMinutes(value) {
  const clock = normalizeScheduleClock(value, '');
  if (!clock) return null;
  const [hour, minute] = clock.split(':').map(Number);
  return hour * 60 + minute;
}

/** User-facing end clock. Midnight is shown as 24:00; storage may stay 00:00. */
export function displayEndClock(value) {
  const raw = String(value || '').trim();
  if (raw === '00:00' || raw === '24:00' || raw === '24:00:00') return '24:00';
  return normalizeScheduleClock(value, raw.slice(0, 5) || '');
}

/** Closing clock. 00:00 and 24:00 mean the end of the day. */
export function scheduleEndMinutes(value) {
  const raw = String(value || '').trim();
  if (raw === '24:00' || raw === '24:00:00') return 24 * 60;
  const start = scheduleMinutes(value);
  if (start == null) return null;
  if (start === 0) return 24 * 60;
  return start;
}

export function isValidDayWindow(start, end) {
  const from = scheduleMinutes(start);
  const to = scheduleEndMinutes(end);
  if (from == null || to == null) return false;
  return to > from;
}

export function scheduleWindowError(schedule) {
  const days = schedule && typeof schedule === 'object' ? schedule : {};
  for (const { dayId } of SCHEDULE_DAYS) {
    const row = days[dayId] || days[Number(dayId)];
    if (!row || row.active === false || row.isOpen === false) continue;
    if (!isValidDayWindow(row.start, row.end)) return dayId;
  }
  return '';
}

export function isClinicOwnerRole(role) {
  const value = String(role || '').trim().toLowerCase();
  return value === 'admin' || value === 'owner';
}

/**
 * Owner/admin edits any staff schedule.
 * A doctor edits their own hours only when no other clinic owner exists (solo).
 * An employee of someone else's clinic cannot edit their own hours.
 */
export function canEditOwnSchedule(user, clinicUsers = []) {
  if (!user?.id) return false;
  if (isClinicOwnerRole(user.role)) return true;
  const others = (clinicUsers || []).filter((row) => String(row?.id) !== String(user.id));
  if (others.some((row) => isClinicOwnerRole(row?.role))) return false;
  return String(user.role || '').toLowerCase() === 'doctor';
}

export function canEditStaffSchedule(actor) {
  return isClinicOwnerRole(actor?.role);
}

/** Hourly labels from start inclusive to end exclusive. 00:00 end is midnight. */
export function hourlySlotsForWindow(startClock, endClock) {
  const start = scheduleMinutes(startClock);
  const end = scheduleEndMinutes(endClock);
  if (start == null || end == null || end <= start) return [];
  const slots = [];
  for (let mins = start; mins < end; mins += 60) {
    const hour = Math.floor(mins / 60);
    if (hour >= 24) break;
    slots.push(`${String(hour).padStart(2, '0')}:00`);
  }
  return slots;
}

export function slotRangeLabel(startClock, endClock) {
  const start = normalizeScheduleClock(startClock, startClock || '');
  const endMins = scheduleMinutes(startClock);
  if (!start || endMins == null) return startClock || '';
  let close = endClock ? normalizeScheduleClock(endClock, '') : '';
  if (!close) {
    const next = endMins + 60;
    close = next >= 24 * 60 ? '24:00' : `${String(Math.floor(next / 60)).padStart(2, '0')}:00`;
  }
  if ((close === '00:00' || close === '24:00') && endMins < 24 * 60) {
    close = '24:00';
  }
  return `${start}–${close}`;
}

export function nextHourClock(startClock) {
  const mins = scheduleMinutes(startClock);
  if (mins == null) return '';
  const next = mins + 60;
  if (next >= 24 * 60) return '00:00';
  return `${String(Math.floor(next / 60)).padStart(2, '0')}:00`;
}

export function schedulesEqual(a, b) {
  return JSON.stringify(normalizeScheduleShape(a)) === JSON.stringify(normalizeScheduleShape(b));
}

function normalizeScheduleShape(schedule) {
  const source = schedule && typeof schedule === 'object' ? schedule : {};
  const out = {};
  for (const { dayId } of SCHEDULE_DAYS) {
    const row = source[dayId] || source[Number(dayId)] || DEFAULT_STAFF_SCHEDULE[dayId];
    const endRaw = String(row?.end || '').trim();
    const end = endRaw === '00:00' || endRaw === '24:00' ? '00:00' : normalizeScheduleClock(row?.end, '18:00');
    let active = true;
    if (row && 'active' in row) active = !!row.active;
    else if (row && 'isOpen' in row) active = !!row.isOpen;
    out[dayId] = {
      active,
      start: normalizeScheduleClock(row?.start, '09:00'),
      end,
    };
  }
  return out;
}

export function notifyScheduleSaved() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('crm-data-updated'));
  window.dispatchEvent(new CustomEvent('crm-schedule-updated'));
}
