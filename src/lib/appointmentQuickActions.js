import { normalizeAppointmentStatus } from './appointmentStatus.js';
import { doctorMaySeeNav } from './roleNav.js';
import { isPageBlocked } from './pageAccess.js';
import { translate } from './appTranslate.js';

/** Existing appointment statuses used by the day-card flow. No new DB values. */
export const DAY_STAGE_STATUSES = ['Scheduled', 'Waiting', 'In Progress', 'Completed', 'No-Show'];

const BADGE_KEYS = {
  Scheduled: 'common.pending',
  Waiting: 'appointments.statusLabels.Waiting',
  'In Progress': 'appointments.inProgress',
  Completed: 'appointments.stageDone',
  'No-Show': 'appointments.statusLabels.No-Show',
  Cancelled: 'dashboard.statusCancelled',
};

const ACTION_KEYS = {
  pay: 'debts.pay',
  treat: 'appointments.actionTreat',
  rebook: 'appointments.actionRebook',
  start: 'appointments.actionStart',
  done: 'appointments.actionFinish',
  arrived: 'appointments.statusLabels.Waiting',
  no_show: 'appointments.statusLabels.No-Show',
};

function langOf(language) {
  return language === 'ru' || language === 'en' ? language : 'uz';
}

export function stageBadgeLabel(status, language = 'uz') {
  const key = normalizeAppointmentStatus(status);
  return translate(BADGE_KEYS[key] || BADGE_KEYS.Scheduled, undefined, langOf(language));
}

/**
 * Next-step actions for one stage.
 * Status actions carry an existing enum value. Screen actions carry a kind
 * the calendar already knows how to open (patient card, payment, rebook).
 */
export function nextStageActions(status, { canPay = false, hasPatient = true, hasVisit = true, language = 'uz' } = {}) {
  const stage = normalizeAppointmentStatus(status);
  const lang = langOf(language);
  const labelOf = (id) => translate(ACTION_KEYS[id], undefined, lang);
  const pay = canPay && hasPatient ? [{ id: 'pay', label: labelOf('pay'), kind: 'pay' }] : [];
  const treat = hasPatient && hasVisit ? [{ id: 'treat', label: labelOf('treat'), kind: 'visit' }] : [];
  const rebook = hasPatient ? [{ id: 'rebook', label: labelOf('rebook'), kind: 'rebook' }] : [];

  if (stage === 'Waiting') {
    return [
      { id: 'start', label: labelOf('start'), status: 'In Progress' },
      { id: 'no_show', label: labelOf('no_show'), status: 'No-Show' },
    ];
  }
  if (stage === 'In Progress') {
    return [
      ...treat,
      ...pay,
      { id: 'done', label: labelOf('done'), status: 'Completed' },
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
    { id: 'arrived', label: labelOf('arrived'), status: 'Waiting' },
    { id: 'no_show', label: labelOf('no_show'), status: 'No-Show' },
  ];
}

/** Other existing statuses, so a mistaken tap can be corrected. */
export function statusCorrections(status, language = 'uz') {
  const current = normalizeAppointmentStatus(status);
  return DAY_STAGE_STATUSES
    .filter((value) => value !== current)
    .map((value) => ({ status: value, label: stageBadgeLabel(value, language) }));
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
