import { normalizeAppointmentStatus } from './appointmentStatus.js';
import { doctorMaySeeNav } from './roleNav.js';
import { isPageBlocked } from './pageAccess.js';

/** Existing appointment statuses used by the day-card flow. No new DB values. */
export const DAY_STAGE_STATUSES = ['Scheduled', 'Waiting', 'In Progress', 'Completed', 'No-Show'];

const BADGE = {
  uz: {
    Scheduled: 'Kutilmoqda',
    Waiting: 'Keldi',
    'In Progress': 'Qabulda',
    Completed: 'Tugadi',
    'No-Show': 'Kelmadi',
    Cancelled: 'Bekor',
  },
  ru: {
    Scheduled: 'Ожидание',
    Waiting: 'Пришёл',
    'In Progress': 'На приёме',
    Completed: 'Готово',
    'No-Show': 'Не пришёл',
    Cancelled: 'Отменено',
  },
  en: {
    Scheduled: 'Waiting',
    Waiting: 'Arrived',
    'In Progress': 'In chair',
    Completed: 'Done',
    'No-Show': 'No-show',
    Cancelled: 'Cancelled',
  },
};

const ACTIONS = {
  uz: { pay: "To'lov", treat: 'Davolash', rebook: 'Qayta yozish', start: 'Qabulga olish', done: 'Tugatish', arrived: 'Keldi', no_show: 'Kelmadi' },
  ru: { pay: 'Оплата', treat: 'Лечение', rebook: 'Перезаписать', start: 'Принять', done: 'Завершить', arrived: 'Пришёл', no_show: 'Не пришёл' },
  en: { pay: 'Payment', treat: 'Treatment', rebook: 'Rebook', start: 'Seat patient', done: 'Finish', arrived: 'Arrived', no_show: 'No-show' },
};

function langOf(language) {
  return language === 'ru' || language === 'en' ? language : 'uz';
}

export function stageBadgeLabel(status, language = 'uz') {
  const key = normalizeAppointmentStatus(status);
  const labels = BADGE[langOf(language)];
  return labels[key] || labels.Scheduled;
}

/**
 * Next-step actions for one stage.
 * Status actions carry an existing enum value. Screen actions carry a kind
 * the calendar already knows how to open (patient card, payment, rebook).
 */
export function nextStageActions(status, { canPay = false, hasPatient = true, hasVisit = true, language = 'uz' } = {}) {
  const stage = normalizeAppointmentStatus(status);
  const labels = ACTIONS[langOf(language)];
  const pay = canPay && hasPatient ? [{ id: 'pay', label: labels.pay, kind: 'pay' }] : [];
  const treat = hasPatient && hasVisit ? [{ id: 'treat', label: labels.treat, kind: 'visit' }] : [];
  const rebook = hasPatient ? [{ id: 'rebook', label: labels.rebook, kind: 'rebook' }] : [];

  if (stage === 'Waiting') {
    return [
      { id: 'start', label: labels.start, status: 'In Progress' },
      { id: 'no_show', label: labels.no_show, status: 'No-Show' },
    ];
  }
  if (stage === 'In Progress') {
    return [
      ...treat,
      ...pay,
      { id: 'done', label: labels.done, status: 'Completed' },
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
    { id: 'arrived', label: labels.arrived, status: 'Waiting' },
    { id: 'no_show', label: labels.no_show, status: 'No-Show' },
  ];
}

/** Other existing statuses, so a mistaken tap can be corrected. */
export function statusCorrections(status, language = 'uz') {
  const current = normalizeAppointmentStatus(status);
  const labels = BADGE[langOf(language)];
  return DAY_STAGE_STATUSES
    .filter((value) => value !== current)
    .map((value) => ({ status: value, label: labels[value] }));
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
