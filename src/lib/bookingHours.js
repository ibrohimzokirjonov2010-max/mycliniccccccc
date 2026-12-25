/** Doctor schedule check that does not pull the app formatter, so node tests can import it. */

import { appointmentWall } from './appointmentWall.js';
import { normalizeWorkHours } from './clinicHours.js';
import {
  displayEndClock,
  hourlySlotsForWindow,
  scheduleEndMinutes,
  scheduleMinutes,
} from './staffSchedule.js';

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function minutes(time) {
  return scheduleMinutes(time);
}

function endMinutes(time) {
  return scheduleEndMinutes(time);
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
  if (!wall.day) return '';
  const hours = parseWorkingHours(workingHours);
  const day = new Date(`${wall.day}T12:00:00Z`).getUTCDay();
  const row = dayRow(hours, day);
  const hasSchedule = !!(hours && Object.keys(hours).length > 0);
  const known = row ? ('active' in row ? !!row.active : ('isOpen' in row ? !!row.isOpen : !!(row.start || row.end))) : null;
  if (known === false || (known == null && hasSchedule && (day === 0 || day === 6))) {
    return 'Shifokor bu kuni dam oladi. Boshqa kunni tanlang.';
  }
  if (!wall.time || !row?.start || !row?.end) return '';
  const slot = minutes(wall.time);
  const start = minutes(row.start);
  const end = endMinutes(row.end);
  if (slot == null || start == null || end == null) return '';
  if (slot < start || slot >= end) {
    const endLabel = displayEndClock(row.end);
    return `Ish vaqti ${String(row.start).slice(0, 5)}–${endLabel}. ${wall.time} bu oraliqda emas.`;
  }
  return '';
}

/** Clinic window: Sunday closed, Mon–Sat start–end. No stored hours means 09:00–18:00. */
export function clinicScheduleWarning(clinic, dateStr, timeStr) {
  if (!clinic) return '';
  const hours = normalizeWorkHours(clinic.start, clinic.end);
  const wall = appointmentWall(dateStr, timeStr);
  if (!wall.day) return '';
  const day = new Date(`${wall.day}T12:00:00Z`).getUTCDay();
  if (day === 0) return 'Klinika yakshanba yopiq. Du–Sha kunlarini tanlang.';
  if (!wall.time) return '';
  const slot = minutes(wall.time);
  const start = hours.start * 60;
  const end = hours.end * 60;
  if (slot == null) return '';
  if (slot < start || slot >= end) {
    const endLabel = hours.end === 24 ? '00:00' : `${String(hours.end).padStart(2, '0')}:00`;
    return `Klinika ish vaqti ${String(hours.start).padStart(2, '0')}:00–${endLabel}. ${wall.time} bu oraliqda emas.`;
  }
  return '';
}

/**
 * Saved doctor hours for that weekday are the booking window.
 * Clinic hours apply only when the doctor has no stored schedule.
 */
export function bookingTimeWarning(workingHours, dateStr, timeStr, clinic) {
  const hours = parseWorkingHours(workingHours);
  const hasSchedule = !!(hours && Object.keys(hours).length > 0);
  if (hasSchedule) return doctorScheduleWarning(workingHours, dateStr, timeStr);
  const doctor = doctorScheduleWarning(workingHours, dateStr, timeStr);
  if (doctor && /dam/.test(doctor)) return doctor;
  const house = clinicScheduleWarning(clinic, dateStr, timeStr);
  if (house && /yopiq/.test(house)) return house;
  return doctor || house;
}

function dayWindow(doc, dateStr) {
  const hours = parseWorkingHours(doc?.workingHours || doc?.working_hours);
  if (!hours || !dateStr) return null;
  const dayKey = appointmentWall(dateStr, '').day || String(dateStr).slice(0, 10);
  const day = new Date(`${dayKey}T12:00:00Z`).getUTCDay();
  const row = dayRow(hours, day);
  if (!row?.start || !row?.end) return null;
  const open = 'active' in row ? !!row.active : ('isOpen' in row ? !!row.isOpen : true);
  if (!open) return null;
  const start = minutes(row.start);
  const end = endMinutes(row.end);
  if (start == null || end == null || end <= start) return null;
  return { start, end, startClock: String(row.start).slice(0, 5), endClock: String(row.end).slice(0, 5) };
}

/**
 * Hours the doctors on screen actually work that day.
 * Saved doctor hours win over the clinic window, including hours past clinic close.
 * No stored doctor schedule keeps the clinic window passed in.
 */
export function slotsForDoctors(doctors, dateStr, clinicSlots) {
  const scheduled = (doctors || []).filter((doc) => {
    const hours = parseWorkingHours(doc?.workingHours || doc?.working_hours);
    return !!(hours && Object.keys(hours).length > 0);
  });
  const windows = scheduled.map((doc) => dayWindow(doc, dateStr)).filter(Boolean);
  if (scheduled.length && !windows.length) return [];
  if (!windows.length) return clinicSlots || [];
  const start = Math.min(...windows.map((window) => window.start));
  const end = Math.max(...windows.map((window) => window.end));
  const startClock = `${String(Math.floor(start / 60)).padStart(2, '0')}:00`;
  const endClock = end >= 24 * 60 ? '00:00' : `${String(Math.floor(end / 60)).padStart(2, '0')}:00`;
  const generated = hourlySlotsForWindow(startClock, endClock);
  return generated.length ? generated : (clinicSlots || []);
}

/** Grid hour bounds for the visible doctors on a date. Falls back to the clinic window. */
export function doctorGridHours(doctors, dateStr, clinicStart, clinicEnd) {
  const windows = (doctors || []).map((doc) => dayWindow(doc, dateStr)).filter(Boolean);
  if (!windows.length) {
    return { start: Number(clinicStart) || 9, end: Number(clinicEnd) || 18 };
  }
  const start = Math.min(...windows.map((window) => window.start));
  const end = Math.max(...windows.map((window) => window.end));
  return {
    start: Math.floor(start / 60),
    end: end >= 24 * 60 ? 24 : Math.ceil(end / 60),
  };
}

/** 'ok' | 'off' | 'outside'. Unknown schedule is 'ok' so clinics without hours keep booking. */
export function scheduleSlotKind(workingHours, dateStr, timeStr, clinic) {
  const warning = bookingTimeWarning(workingHours, dateStr, timeStr, clinic);
  if (!warning) return 'ok';
  return /dam|yopiq/.test(warning) ? 'off' : 'outside';
}

export function canBookSlot({ workingHours, date, time, clinic, isManager = false, override = false } = {}) {
  const warning = bookingTimeWarning(workingHours, date, time, clinic);
  const kind = warning ? (/dam|yopiq/.test(warning) ? 'off' : 'outside') : 'ok';
  if (!warning) return { ok: true, kind, warning: '' };
  if (isManager && override) return { ok: true, kind, warning, override: true };
  return { ok: false, kind, warning };
}

export const SCHEDULE_OVERRIDE_MARK = '[SCHEDULE_OVERRIDE]';
