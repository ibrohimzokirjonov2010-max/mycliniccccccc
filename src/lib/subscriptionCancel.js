/**
 * Self-serve subscription cancellation.
 * State lives in the clinics.logo [EXT] JSON. No clinics column is required.
 * A canceled clinic keeps CRM access until expires_at; the card must not be charged.
 */

import { translate } from './appTranslate.js';

const CANCEL_STATUS = new Set(['canceled', 'cancelled']);

export const CANCEL_MARK_KEYS = [
  'canceled_at',
  'cancelled_at',
  'cancel_at_period_end',
  'canceled_by',
  'canceled_by_role',
  'canceled_from_status',
];

/** Keys a clinic-settings save must not write back over the server copy. */
export const SUBSCRIPTION_CONTROL_KEYS = ['subscription_status', ...CANCEL_MARK_KEYS];

function text(value) {
  return String(value ?? '').trim().toLowerCase();
}

function present(value) {
  return value != null && String(value).trim() !== '';
}

function extOf(clinic) {
  return clinic?.ext && typeof clinic.ext === 'object' ? clinic.ext : {};
}

function read(clinic, key) {
  const ext = extOf(clinic);
  if (clinic && clinic[key] != null && clinic[key] !== '') return clinic[key];
  if (ext[key] != null && ext[key] !== '') return ext[key];
  return undefined;
}

/**
 * True when this clinic must not be charged.
 * Matches support edits as well as the self-serve endpoint:
 * subscription_status or status of canceled/cancelled in any casing,
 * a canceled_at / cancelled_at stamp, or cancel_at_period_end.
 */
export function isCanceledSubscription(clinic) {
  if (!clinic || typeof clinic !== 'object') return false;
  const ext = extOf(clinic);
  const statuses = [
    clinic.subscription_status,
    ext.subscription_status,
    clinic.status,
    ext.status,
  ];
  if (statuses.some((value) => CANCEL_STATUS.has(text(value)))) return true;
  if (present(clinic.canceled_at) || present(ext.canceled_at)) return true;
  if (present(clinic.cancelled_at) || present(ext.cancelled_at)) return true;
  const flag = clinic.cancel_at_period_end ?? ext.cancel_at_period_end;
  return flag === true || text(flag) === 'true';
}

export function omitSubscriptionControl(record) {
  const next = { ...(record || {}) };
  SUBSCRIPTION_CONTROL_KEYS.forEach((key) => { delete next[key]; });
  return next;
}

export function withoutCancelMarks(record) {
  const next = { ...(record || {}) };
  CANCEL_MARK_KEYS.forEach((key) => { delete next[key]; });
  return next;
}

/** Calendar day the clinic may still sign in. expires_at is what clinicExpired reads. */
export function accessUntilRaw(clinic) {
  const raw = read(clinic, 'expires_at') || read(clinic, 'period_ends_at') || read(clinic, 'trial_ends_at') || '';
  return String(raw).slice(0, 10);
}

export function formatAccessDay(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || '').trim());
  if (!match) return '';
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export function formatCanceledStamp(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '').trim();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tashkent',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value || '';
  const day = `${get('day')}.${get('month')}.${get('year')}`;
  const clock = `${get('hour')}:${get('minute')}`;
  return clock === ':' ? day : `${day} ${clock}`;
}

/** Trial copy vs paid copy. A stored canceled_from_status keeps the original phase. */
export function subscriptionPhase(clinic) {
  const status = text(read(clinic, 'subscription_status'));
  const from = text(read(clinic, 'canceled_from_status'));
  const phase = CANCEL_STATUS.has(status) ? from : status;
  if (phase === 'trialing') return 'trial';
  if (phase === 'active' || phase === 'past_due' || phase === 'expired') return 'paid';
  if (present(read(clinic, 'last_payment_date'))) return 'paid';
  if (present(read(clinic, 'trial_ends_at'))) return 'trial';
  return 'paid';
}

export function accessDayLabel(clinic) {
  return formatAccessDay(accessUntilRaw(clinic)) || translate('remaining.lib.unlimited');
}

export function cancelConfirmText(clinic) {
  const day = accessDayLabel(clinic);
  if (subscriptionPhase(clinic) === 'trial') {
    return translate('remaining.lib.cancelTrialConfirm', { day });
  }
  return translate('remaining.lib.cancelPaidConfirm', { day });
}

export function canceledActiveText(clinic) {
  return translate('remaining.lib.canceledActive', { day: accessDayLabel(clinic) });
}

export function cancelExt(ext, { userId, role, at }) {
  const current = ext && typeof ext === 'object' ? ext : {};
  if (isCanceledSubscription({ ext: current, ...current })) {
    return { ext: { ...current }, changed: false };
  }
  const previous = text(current.subscription_status) || 'active';
  return {
    changed: true,
    ext: {
      ...current,
      subscription_status: 'canceled',
      canceled_at: at,
      cancel_at_period_end: true,
      canceled_by: String(userId || ''),
      canceled_by_role: text(role) || 'admin',
      canceled_from_status: previous,
    },
  };
}

export function resumeExt(ext, clinic, today) {
  const current = ext && typeof ext === 'object' ? ext : {};
  // Row status (Active/Inactive) is not a cancel stamp. Only the EXT marks are undone.
  const view = {
    ext: current,
    subscription_status: current.subscription_status,
    canceled_at: current.canceled_at,
    cancelled_at: current.cancelled_at,
    cancel_at_period_end: current.cancel_at_period_end,
    status: current.status,
  };
  if (!isCanceledSubscription(view)) return { ext: { ...current }, changed: false, error: null };
  const end = accessUntilRaw({ ...(clinic || {}), ext: current });
  if (end && end < String(today || '').slice(0, 10)) {
    return { ext: current, changed: false, error: 'period_ended' };
  }
  const saved = text(current.canceled_from_status);
  let restored = saved && !CANCEL_STATUS.has(saved) ? saved : '';
  if (!restored) {
    const trialEnd = String(current.trial_ends_at || clinic?.trial_ends_at || '').slice(0, 10);
    const paid = present(clinic?.last_payment_date) || present(current.last_payment_date);
    restored = !paid && trialEnd && trialEnd >= String(today || '').slice(0, 10) ? 'trialing' : 'active';
  }
  const next = { ...current, subscription_status: restored };
  CANCEL_MARK_KEYS.forEach((key) => { delete next[key]; });
  return { ext: next, changed: true, error: null };
}
