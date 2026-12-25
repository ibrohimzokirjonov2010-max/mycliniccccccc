/** Doctor schedule check that does not pull the app formatter, so node tests can import it. */

import { appointmentWall } from './appointmentWall.js';
import { normalizeWorkHours } from './clinicHours.js';
import { translate } from './appTranslate.js';

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function minutes(time) {
  if (!time) return null;
  const [h, m] = String(time).split(':');
  const hour = Number(h);
  const min = Number(m || 0);
  if (!Number.isFinite(hour)) return null;
  return hour * 60 + (Number.isFinite(min) ? min : 0);
}

/** workingHours may be an object or a JSON string stored on the user row. */
export function parseWorkingHours(workingHours) {
  if (!workingHours) return null;
  if (typeof workingHours === 'string') {
    const text = workingHours.trim();
    if (!text || text === 'null') return null;
    try {
      const parsed = JSON.parse(text);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  if (typeof workingHours === 'object' && !Array.isArray(workingHours)) return workingHours;
  return null;
}

function dayRow(workingHours, jsDay) {
  const hours = parseWorkingHours(workingHours);
  if (!hours) return null;
  return hours[jsDay] || hours[String(jsDay)] || hours[DAY_NAMES[jsDay]] || null;
}

function doctorScheduleWarning(workingHours, dateStr, timeStr) {
  const wall = appointmentWall(dateStr, timeStr);
  if (!wall.day) return { kind: 'ok', warning: '' };
  const hours = parseWorkingHours(workingHours);
  const day = new Date(`${wall.day}T12:00:00Z`).getUTCDay();
  const row = dayRow(hours, day);
  const hasSchedule = !!(hours && Object.keys(hours).length > 0);
  const known = row ? ('active' in row ? !!row.active : ('isOpen' in row ? !!row.isOpen : !!(row.start || row.end))) : null;
  if (known === false || (known == null && hasSchedule && (day === 0 || day === 6))) {
    return { kind: 'off', warning: translate('remaining.lib.doctorDayOff') };
  }
  if (!wall.time || !row?.start || !row?.end) return { kind: 'ok', warning: '' };
  const slot = minutes(wall.time);
  const start = minutes(row.start);
  const end = minutes(row.end);
  if (slot == null || start == null || end == null) return { kind: 'ok', warning: '' };
  if (slot < start || slot >= end) {
    return {
      kind: 'outside',
      warning: translate('remaining.lib.doctorHoursOutside', {
        start: String(row.start).slice(0, 5),
        end: String(row.end).slice(0, 5),
        time: wall.time,
      }),
    };
  }
  return { kind: 'ok', warning: '' };
}

/** Clinic window: Sunday closed, Mon–Sat start–end. No stored hours means 09:00–18:00. */
function clinicScheduleResult(clinic, dateStr, timeStr) {
  if (!clinic) return { kind: 'ok', warning: '' };
  const hours = normalizeWorkHours(clinic.start, clinic.end);
  const wall = appointmentWall(dateStr, timeStr);
  if (!wall.day) return { kind: 'ok', warning: '' };
  const day = new Date(`${wall.day}T12:00:00Z`).getUTCDay();
  if (day === 0) return { kind: 'off', warning: translate('remaining.lib.clinicSundayClosed') };
  if (!wall.time) return { kind: 'ok', warning: '' };
  const slot = minutes(wall.time);
  const start = hours.start * 60;
  const end = hours.end * 60;
  if (slot == null) return { kind: 'ok', warning: '' };
  if (slot < start || slot >= end) {
    const endLabel = hours.end === 24 ? '00:00' : `${String(hours.end).padStart(2, '0')}:00`;
    return {
      kind: 'outside',
      warning: translate('remaining.lib.clinicHoursOutside', {
        start: `${String(hours.start).padStart(2, '0')}:00`,
        end: endLabel,
        time: wall.time,
      }),
    };
  }
  return { kind: 'ok', warning: '' };
}

export function clinicScheduleWarning(clinic, dateStr, timeStr) {
  return clinicScheduleResult(clinic, dateStr, timeStr).warning;
}

/**
 * Doctor schedule AND clinic hours. A missing doctor schedule does not
 * fall open: the clinic window still applies when `clinic` is passed.
 */
function bookingTimeResult(workingHours, dateStr, timeStr, clinic) {
  const doctor = doctorScheduleWarning(workingHours, dateStr, timeStr);
  if (doctor.kind === 'off') return doctor;
  const house = clinicScheduleResult(clinic, dateStr, timeStr);
  if (house.kind === 'off') return house;
  if (doctor.warning) return doctor;
  return house;
}

export function bookingTimeWarning(workingHours, dateStr, timeStr, clinic) {
  return bookingTimeResult(workingHours, dateStr, timeStr, clinic).warning;
}

/**
 * Hours the doctors on screen actually work that day.
 * No stored doctor schedule keeps the clinic window passed in.
 * A booked time outside the window is added by the grid itself.
 */
export function slotsForDoctors(doctors, dateStr, clinicSlots) {
  const windows = (doctors || []).map((doc) => {
    const hours = parseWorkingHours(doc?.workingHours || doc?.working_hours);
    if (!hours || !dateStr) return null;
    const day = new Date(`${appointmentWall(dateStr, '').day || String(dateStr).slice(0, 10)}T12:00:00Z`).getUTCDay();
    const row = dayRow(hours, day);
    if (!row?.start || !row?.end) return null;
    const open = 'active' in row ? !!row.active : ('isOpen' in row ? !!row.isOpen : true);
    if (!open) return null;
    const start = minutes(row.start);
    const end = minutes(row.end);
    if (start == null || end == null || end <= start) return null;
    return { start, end };
  }).filter(Boolean);
  if (!windows.length) return clinicSlots || [];
  const start = Math.min(...windows.map((window) => window.start));
  const end = Math.max(...windows.map((window) => window.end));
  return (clinicSlots || []).filter((time) => {
    const slot = minutes(time);
    return slot != null && slot >= start && slot < end;
  });
}

/** 'ok' | 'off' | 'outside'. Unknown schedule is 'ok' so clinics without hours keep booking. */
export function scheduleSlotKind(workingHours, dateStr, timeStr, clinic) {
  return bookingTimeResult(workingHours, dateStr, timeStr, clinic).kind;
}

export function canBookSlot({ workingHours, date, time, clinic, isManager = false, override = false } = {}) {
  const result = bookingTimeResult(workingHours, date, time, clinic);
  const { kind, warning } = result;
  if (!warning) return { ok: true, kind, warning: '' };
  if (isManager && override) return { ok: true, kind, warning, override: true };
  return { ok: false, kind, warning };
}

export const SCHEDULE_OVERRIDE_MARK = '[SCHEDULE_OVERRIDE]';
