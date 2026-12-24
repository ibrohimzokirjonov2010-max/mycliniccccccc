import { formatAppointmentTimeForWrite } from './appointmentBookingTime.js';
import { normalizeAppointmentStatus } from './appointmentStatus.js';

/** YYYY-MM-DD for the appointments date column. */
export function appointmentDateOnly(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const clean = raw.split('T')[0];
  if (clean.includes('.')) {
    const [d, m, y] = clean.split('.');
    if (d && d.length === 4) return `${d}-${m}-${y}`;
    if (y && m && d) return `${y}-${m}-${d}`;
  }
  return clean;
}

/**
 * Payload written to appointments. Status is always a canonical DB value
 * so a translated label cannot be stored and then read back as Scheduled.
 */
export function buildAppointmentWritePayload(form = {}) {
  const payload = {
    ...form,
    date: appointmentDateOnly(form.date),
    time: formatAppointmentTimeForWrite(form.time),
    duration: Number(form.duration) || 30,
    price: Number(form.price) || 0,
    status: normalizeAppointmentStatus(form.status),
  };
  // The plan link lives in notes as [[plan_id:...]] on the write path the modal already uses.
  delete payload.plan_id;
  Object.keys(payload).forEach((key) => {
    if (payload[key] === '' || payload[key] === undefined) delete payload[key];
  });
  payload.status = normalizeAppointmentStatus(form.status);
  return payload;
}
