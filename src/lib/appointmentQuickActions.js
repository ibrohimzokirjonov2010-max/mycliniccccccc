import { normalizeAppointmentStatus } from './appointmentStatus.js';
import { doctorMaySeeNav } from './roleNav.js';
import { isPageBlocked } from './pageAccess.js';

/** Existing appointment statuses used by the day-card flow. No new DB values. */
export const DAY_STAGE_STATUSES = ['Scheduled', 'Waiting', 'In Progress', 'Completed', 'No-Show'];

const BADGE = {
  Scheduled: 'Kutilmoqda',
  Waiting: 'Keldi',
  'In Progress': 'Qabulda',
  Completed: 'Tugadi',
  'No-Show': 'Kelmadi',
  Cancelled: 'Bekor',
};

export function stageBadgeLabel(status) {
  const key = normalizeAppointmentStatus(status);
  return BADGE[key] || BADGE.Scheduled;
}

/**
 * Next-step actions for one stage.
 * Status actions carry an existing enum value. Screen actions carry a kind
 * the calendar already knows how to open (patient card, payment, rebook).
 */
export function nextStageActions(status, { canPay = false, hasPatient = true, hasVisit = true } = {}) {
  const stage = normalizeAppointmentStatus(status);
  const pay = canPay && hasPatient ? [{ id: 'pay', label: "To'lov", kind: 'pay' }] : [];
  const treat = hasPatient && hasVisit ? [{ id: 'treat', label: 'Davolash', kind: 'visit' }] : [];
  const rebook = hasPatient ? [{ id: 'rebook', label: 'Qayta yozish', kind: 'rebook' }] : [];

  if (stage === 'Waiting') {
    return [
      { id: 'start', label: 'Qabulga olish', status: 'In Progress' },
      { id: 'no_show', label: 'Kelmadi', status: 'No-Show' },
    ];
  }
  if (stage === 'In Progress') {
    return [
      ...treat,
      ...pay,
      { id: 'done', label: 'Tugatish', status: 'Completed' },
    ];
  }
  if (stage === 'Completed') {
    return [...pay, ...rebook];
  }
  if (stage === 'No-Show') {
    return [...rebook];
  }
  if (stage === 'Cancelled') return [];
  return [
    { id: 'arrived', label: 'Keldi', status: 'Waiting' },
    { id: 'no_show', label: 'Kelmadi', status: 'No-Show' },
  ];
}

/** Other existing statuses, so a mistaken tap can be corrected. */
export function statusCorrections(status) {
  const current = normalizeAppointmentStatus(status);
  return DAY_STAGE_STATUSES
    .filter((value) => value !== current)
    .map((value) => ({ status: value, label: BADGE[value] }));
}

export function applyStatusOptimistic(appointments, id, status) {
  return (appointments || []).map((row) => (
    String(row.id) === String(id) ? { ...row, status } : row
  ));
}

/** Same gate as the mobile payments tab. Doctors stay closed unless page_access grants it. */
export function mayOfferPayment(user) {
  if (!user) return false;
  return doctorMaySeeNav(user, '/payments') && !isPageBlocked(user, '/payments');
}
