/**
 * Calendar grids draw the working-hours window, then stretch that window so
 * every saved appointment of the day still has a row. Extra rows stay visible
 * and marked; they do not become newly bookable empty slots.
 */

import { appointmentWall } from './appointmentWall.js';

function clockMinutes(time) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(time || '').trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

function hourClock(mins) {
  const hour = Math.max(0, Math.min(23, Math.floor(Number(mins) / 60)));
  return `${String(hour).padStart(2, '0')}:00`;
}

function sortHourSlots(slots) {
  return [...slots].sort((a, b) => (clockMinutes(a) ?? 0) - (clockMinutes(b) ?? 0));
}

function dateSetOf(dates) {
  if (dates == null || dates === '') return null;
  const list = Array.isArray(dates) ? dates : [dates];
  const set = new Set(list.map((value) => String(value || '').slice(0, 10)).filter(Boolean));
  return set.size ? set : null;
}

/** Hourly slot that contains this appointment, plus the last hour it still occupies. */
export function appointmentHourSpan(appointment, slotMinutes = 60) {
  const wall = appointmentWall(appointment?.date, appointment?.time);
  const start = clockMinutes(wall.time || appointment?.time);
  if (start == null) return null;
  const step = Math.max(1, Number(slotMinutes) || 60);
  const duration = Math.max(15, Number(appointment?.duration) || 30);
  const lastInstant = Math.max(start, start + duration - 1);
  return {
    day: wall.day,
    startSlot: Math.floor(start / step) * step,
    endSlot: Math.floor(lastInstant / step) * step,
  };
}

/**
 * Working-hours slots plus a continuous hourly range covering the earliest
 * and latest appointment, rounded to the slot.
 */
export function extendSlotsForAppointments(baseSlots, appointments, {
  dates,
  includeCancelled = false,
  slotMinutes = 60,
} = {}) {
  const slots = new Set(baseSlots || []);
  const days = dateSetOf(dates);
  const step = Math.max(1, Number(slotMinutes) || 60);
  let minSlot = Infinity;
  let maxSlot = -Infinity;

  for (const slot of slots) {
    const mins = clockMinutes(slot);
    if (mins == null) continue;
    minSlot = Math.min(minSlot, mins);
    maxSlot = Math.max(maxSlot, mins);
  }

  for (const appointment of appointments || []) {
    if (!includeCancelled && String(appointment?.status || '') === 'Cancelled') continue;
    const span = appointmentHourSpan(appointment, step);
    if (!span) continue;
    if (days && span.day && !days.has(span.day)) continue;
    minSlot = Math.min(minSlot, span.startSlot);
    maxSlot = Math.max(maxSlot, span.endSlot);
  }

  if (!Number.isFinite(minSlot) || !Number.isFinite(maxSlot)) return sortHourSlots(slots);

  for (let mins = minSlot; mins <= maxSlot; mins += step) {
    slots.add(hourClock(mins));
  }
  return sortHourSlots(slots);
}

export function slotIsOutsideWorkingHours(slot, workingSlots) {
  return !(workingSlots || []).includes(slot);
}

/** True when this clock sits outside the rendered working-hours window. */
export function appointmentIsOutsideWorkingHours(appointment, workingSlots) {
  const span = appointmentHourSpan(appointment);
  if (!span) return false;
  return slotIsOutsideWorkingHours(hourClock(span.startSlot), workingSlots);
}

export function appointmentDoctor(doctors, appointment) {
  const id = appointment?.doctor_id;
  const name = String(appointment?.doctor_name || '').trim().toLowerCase();
  return (doctors || []).find((doc) => id != null && String(doc.id) === String(id))
    || (doctors || []).find((doc) => {
      const label = String(doc?.name || doc?.full_name || '').trim().toLowerCase();
      return name && label && label === name;
    })
    || null;
}

/** Side-by-side lanes for appointments that share one week-grid cell. */
export function layoutOverlappingCards(appointments) {
  const rows = [...(appointments || [])];
  const laneCount = Math.max(1, rows.length);
  return rows.map((appointment, lane) => ({ appointment, lane, laneCount }));
}
