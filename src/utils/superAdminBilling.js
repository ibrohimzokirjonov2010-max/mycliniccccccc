import { resolveClinicPlan } from '../lib/planAccess.js';
import { isCanceledSubscription, CANCEL_MARK_KEYS } from '../lib/subscriptionCancel.js';
import { translate } from '../i18n/translate.js';

/** Billing helpers for the Super Admin control room. Pure functions, no React. */

function billingT(key, params, fallback) {
  const value = translate(key, params);
  return value === key && fallback ? fallback : value;
}

export const LEDGER_STORAGE_KEY = 'system_payment_ledger';

/** Catalog prices. Older public prices stay "known" so historical clinics are not marked custom. */
export const LEGACY_FEES = { basic: 99000, pro: 189000, premium: 349000 };

export const LANDING_TARIFFS = [
  { id: 'basic', name: 'Basic', priceUzs: 99000, crmPlan: 'basic' },
  { id: 'pro', name: 'Pro', priceUzs: 189000, crmPlan: 'pro' },
  { id: 'premium', name: 'Premium', priceUzs: 349000, crmPlan: 'premium' },
  { id: 'trial', get name() { return billingT('remaining.superAdmin.trial', undefined, 'Sinov'); }, priceUzs: 0, crmPlan: 'basic' }, // i18n-allow: uz fallback until remaining keys merge
];

const HISTORICAL_FEES = {
  basic: [990000],
  pro: [1990000, 3490000],
  premium: [3490000],
};

export const PLAN_CATALOG = {
  basic: {
    id: 'basic',
    label: 'BASIC',
    landing: ['Basic'],
    catalogPrice: LEGACY_FEES.basic,
    landingPrices: LANDING_TARIFFS.filter((plan) => plan.crmPlan === 'basic' && plan.id !== 'trial'),
    get summary() { return billingT('remaining.superAdmin.planBasicSummary', undefined, 'Yakka shifokor yoki kichik kabinet. Oylik 99 000 so\'m. Yillik to\'lov 10 oy.'); }, // i18n-allow: uz fallback until remaining keys merge
  },
  pro: {
    id: 'pro',
    label: 'PRO',
    landing: ['Pro'],
    catalogPrice: LEGACY_FEES.pro,
    landingPrices: LANDING_TARIFFS.filter((plan) => plan.crmPlan === 'pro'),
    get summary() { return billingT('remaining.superAdmin.planProSummary', undefined, '2–5 kreslolik klinika. Oylik 189 000 so\'m. Implant, xodim, ombor va hisobot shu tarifda.'); }, // i18n-allow: uz fallback until remaining keys merge
  },
  premium: {
    id: 'premium',
    label: 'PREMIUM',
    landing: ['Premium'],
    catalogPrice: LEGACY_FEES.premium,
    landingPrices: LANDING_TARIFFS.filter((plan) => plan.crmPlan === 'premium'),
    get summary() { return billingT('remaining.superAdmin.planPremiumSummary', undefined, 'Katta klinika va filiallar. Oylik 349 000 so\'m. Dasturiy qism PRO bilan bir xil.'); }, // i18n-allow: uz fallback until remaining keys merge
  },
};

export function getPlanMappingNote() {
  // i18n-allow: uz fallback until remaining keys merge
  return billingT('remaining.superAdmin.planMappingNote', undefined, 'BASIC 99 000, PRO 189 000, PREMIUM 349 000 so\'m / oy. Yillik to\'lov 10 oy (2 oy bepul). 14 kunlik sinov tanlangan tarifda ochiladi. Eski 990 000 / 1 990 000 / 3 490 000 summalar tarixiy to\'lov sifatida qoladi.');
}

export const PLAN_MAPPING_NOTE = {
  toString() { return getPlanMappingNote(); },
  valueOf() { return getPlanMappingNote(); },
  [Symbol.toPrimitive]() { return getPlanMappingNote(); },
};

export const METHOD_LABELS = {
  get manual() { return billingT('remaining.superAdmin.methodManual', undefined, 'Qo\'lda'); }, // i18n-allow: uz fallback until remaining keys merge
  payme: 'Payme',
  click: 'Click',
  mock: 'Mock',
  get trial() { return billingT('remaining.superAdmin.trial', undefined, 'Sinov'); }, // i18n-allow: uz fallback until remaining keys merge
};

export const WEBHOOK_LABELS = {
  get not_required() { return billingT('remaining.superAdmin.webhookNotRequired', undefined, 'Shart emas'); }, // i18n-allow: uz fallback until remaining keys merge
  get not_configured() { return billingT('remaining.superAdmin.webhookNotConfigured', undefined, 'Sozlanmagan'); }, // i18n-allow: uz fallback until remaining keys merge
  get waiting() { return billingT('remaining.superAdmin.webhookWaiting', undefined, 'Kutilmoqda'); }, // i18n-allow: uz fallback until remaining keys merge
  get received() { return billingT('remaining.superAdmin.webhookReceived', undefined, 'Qabul qilindi'); }, // i18n-allow: uz fallback until remaining keys merge
  get failed() { return billingT('remaining.superAdmin.webhookFailed', undefined, 'Xato'); }, // i18n-allow: uz fallback until remaining keys merge
};

export const SOURCE_LABELS = {
  get manual() { return billingT('remaining.superAdmin.methodManual', undefined, 'Qo\'lda'); }, // i18n-allow: uz fallback until remaining keys merge
  landing: 'Landing',
  telegram: 'Telegram',
  get referral() { return billingT('remaining.superAdmin.sourceReferral', undefined, 'Tavsiya'); }, // i18n-allow: uz fallback until remaining keys merge
  get other() { return billingT('common.other'); },
};

export const LIFECYCLE_META = {
  get trialing() { return { key: 'trialing', label: billingT('remaining.superAdmin.lifeTrial', undefined, 'Sinov'), badge: 'trial' }; }, // i18n-allow: uz fallback until remaining keys merge
  get active() { return { key: 'active', label: billingT('remaining.superAdmin.lifeActive', undefined, 'Faol'), badge: 'active' }; }, // i18n-allow: uz fallback until remaining keys merge
  get expiring() { return { key: 'expiring', label: billingT('remaining.superAdmin.lifeExpiring', undefined, 'Tugayapti'), badge: 'expiring' }; }, // i18n-allow: uz fallback until remaining keys merge
  get past_due() { return { key: 'past_due', label: billingT('remaining.superAdmin.lifePastDue', undefined, 'Qarzdor'), badge: 'past_due' }; }, // i18n-allow: uz fallback until remaining keys merge
  get expired() { return { key: 'expired', label: billingT('remaining.superAdmin.lifeExpired', undefined, 'Tugagan'), badge: 'expired' }; }, // i18n-allow: uz fallback until remaining keys merge
  get canceled() { return { key: 'canceled', label: billingT('remaining.superAdmin.lifeCanceled', undefined, 'Bekor qilingan'), badge: 'canceled' }; }, // i18n-allow: uz fallback until remaining keys merge
};

const DAY_MS = 86400000;

export function startOfDay(value = new Date()) {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function parseDay(value) {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  parsed.setHours(0, 0, 0, 0);
  return parsed;
}

export function formatDay(value) {
  const date = value instanceof Date ? value : parseDay(value);
  if (!date || Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMoney(value) {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount)) return '0';
  return Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function catalogPlanKey(plan) {
  if (plan === 'premium' || plan === 'klinika') return 'premium'; // i18n-allow: stored plan id
  if (plan === 'basic' || plan === 'start') return 'basic';
  return 'pro';
}

export function catalogAmount(plan) {
  return PLAN_CATALOG[catalogPlanKey(plan)].catalogPrice;
}

export function knownMonthlyFees(plan) {
  const key = catalogPlanKey(plan);
  const fees = new Set([LEGACY_FEES[key]]);
  LANDING_TARIFFS.forEach((tariff) => {
    if (tariff.crmPlan === key) fees.add(tariff.priceUzs);
  });
  (HISTORICAL_FEES[key] || []).forEach((fee) => fees.add(fee));
  return fees;
}

export function isCustomMonthly(clinic) {
  const fee = Number(clinic?.monthly_fee);
  if (!Number.isFinite(fee) || fee === 0) return false;
  return !knownMonthlyFees(clinic?.plan).has(fee);
}

/**
 * Final fee-0 rule. 0 counts as 0 and is labelled Bepul/Ichki.
 * Kept as one constant so a future pricing decision is a single edit.
 */
export const ZERO_FEE_POLICY = 'zero';

/**
 * Test and demo clinics. Excluded from every MRR figure.
 * Identity list only: do not write these flags into the database.
 */
export const MRR_EXCLUDED_CLINIC_IDS = Object.freeze([
  'demo_clinic',
  'qa_review_0212',
  'qa_test_1811',
]);

export function normalizeClinicId(id) {
  return String(id || '').toLowerCase().trim();
}

export function isMrrExcludedClinic(clinic) {
  if (MRR_EXCLUDED_CLINIC_IDS.includes(normalizeClinicId(clinic?.id))) return true;
  return clinic?.is_internal === true || clinic?.is_test === true || clinic?.is_demo === true;
}

export function feeBadge(clinic) {
  const fee = Number(clinic?.monthly_fee);
  if (!Number.isFinite(fee) || fee <= 0) return billingT('remaining.superAdmin.freeInternal', undefined, 'Bepul/Ichki'); // i18n-allow: uz fallback until remaining keys merge
  return '';
}

export function displayMonthlyFee(clinic) {
  const fee = Number(clinic?.monthly_fee);
  if (Number.isFinite(fee) && fee > 0) return fee;
  if (ZERO_FEE_POLICY === 'catalog') return catalogAmount(resolveClinicPlan(clinic));
  return 0;
}

function isAnnualClinic(clinic) {
  const cycle = String(clinic?.billing_cycle || clinic?.billing_period || '').toLowerCase();
  return cycle === 'year' || cycle === 'yearly' || cycle === 'annual';
}

/**
 * Period charge stored on the clinic. Annual clinics should keep 10 monthly prices
 * in monthly_fee. Older annual rows that still store the catalog monthly price are
 * converted with * 10 so MRR stays exact.
 */
export function periodChargeAmount(clinic) {
  const catalog = catalogAmount(resolveClinicPlan(clinic));
  const fee = Number(clinic?.monthly_fee);
  if (!isAnnualClinic(clinic)) {
    if (Number.isFinite(fee) && fee > 0) return fee;
    return ZERO_FEE_POLICY === 'catalog' ? catalog : 0;
  }
  if (Number.isFinite(fee) && fee > 0) {
    if (catalog > 0 && fee < catalog * 2) return fee * 10;
    return fee;
  }
  return catalog * 10;
}

export function recurringMonthlyAmount(clinic) {
  const charge = periodChargeAmount(clinic);
  if (!Number.isFinite(charge) || charge <= 0) return 0;
  return isAnnualClinic(clinic) ? charge / 12 : charge;
}

/**
 * Active and expiring paid clinics only. Trials, including a trial that is about to end, stay out.
 * A canceled subscription leaves MRR immediately (churn-pending). Access continues until expires_at,
 * but the fee is not counted while cancellation is pending and is not counted after the period ends.
 */
export function countsTowardMrr(clinic, now = new Date()) {
  if (!clinic || isMrrExcludedClinic(clinic)) return false;
  if (isCanceledSubscription(clinic)) return false;
  const life = resolveLifecycle(clinic, now);
  if (life.trial) return false;
  return life.key === 'active' || life.key === 'expiring';
}

/** Single MRR source for the dashboard, the clinic-list total, and the plan cards. */
export function summarizeMrr(clinics, now = new Date()) {
  const byPlan = { basic: 0, pro: 0, premium: 0 };
  let total = 0;
  (clinics || []).forEach((clinic) => {
    if (!countsTowardMrr(clinic, now)) return;
    const amount = recurringMonthlyAmount(clinic);
    total += amount;
    const plan = resolveClinicPlan(clinic);
    const key = plan === 'basic' || plan === 'premium' ? plan : 'pro';
    byPlan[key] += amount;
  });
  return { total, byPlan };
}

export function latestPaidDate(clinic, payments = []) {
  const id = normalizeClinicId(clinic?.id);
  let best = '';
  (payments || []).forEach((row) => {
    if (normalizeClinicId(row?.clinic_id) !== id) return;
    if (String(row?.status || 'paid') !== 'paid') return;
    const day = String(row.paid_at || row.created_at || row.date || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && day > best) best = day;
  });
  if (best) return best;
  const column = String(clinic?.last_payment_date || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(column) ? column : '';
}

export function subscriptionPaymentsToLedger(payments, clinics = []) {
  const names = new Map((clinics || []).map((clinic) => [normalizeClinicId(clinic.id), clinic.name || clinic.id]));
  return (payments || []).map((row) => {
    const provider = String(row.provider || 'manual');
    const method = provider === 'click_card' ? 'click' : provider;
    const date = String(row.paid_at || row.created_at || '').slice(0, 10);
    return {
      id: `sp_${row.id}`,
      clinic_id: row.clinic_id,
      clinic_name: names.get(normalizeClinicId(row.clinic_id)) || row.clinic_id,
      date,
      paidAt: row.paid_at || date,
      amount: Number(row.amount || 0),
      amountUzs: Number(row.amount || 0),
      method,
      status: row.status || 'paid',
      period_label: row.months ? billingT('remaining.superAdmin.periodMonths', { months: row.months }, `+${row.months} oy`) : (row.note || '—'), // i18n-allow: uz fallback until remaining keys merge
      webhook_status: method === 'manual' ? 'not_required' : '',
      note: row.note || '',
      created_at: row.created_at || row.paid_at || date,
      source: 'subscription_payments',
    };
  }).sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
}

const BACKUP_DROP = /password|passwd|secret|token|api_key|license|phone|email|salary|commission/i;

export function stripBackupValue(value) {
  if (Array.isArray(value)) return value.map(stripBackupValue);
  if (!value || typeof value !== 'object') return value;
  const next = {};
  Object.entries(value).forEach(([key, item]) => {
    if (BACKUP_DROP.test(key)) return;
    next[key] = stripBackupValue(item);
  });
  return next;
}

export function daysBetween(from, to) {
  return Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS);
}

export function getTimeRemaining(expiryDateStr, now = new Date()) {
  if (!expiryDateStr) {
    return {
      text: billingT('remaining.superAdmin.unlimited', undefined, 'Muddatsiz'), // i18n-allow: uz fallback until remaining keys merge
      color: 'text-slate-500',
      bg: 'bg-slate-500/10 border-slate-500/20',
      isUrgent: false,
      days: null,
    };
  }
  const expiry = parseDay(expiryDateStr);
  if (!expiry) {
    return {
      text: billingT('common.unknown'),
      color: 'text-slate-500',
      bg: 'bg-slate-500/10 border-slate-500/20',
      isUrgent: false,
      days: null,
    };
  }
  const diffDays = daysBetween(now, expiry);

  if (diffDays < 0) {
    return { text: billingT('remaining.superAdmin.expired', undefined, 'Muddati tugagan'), color: 'text-rose-400', bg: 'bg-rose-500/10 border-rose-500/30', isUrgent: true, days: diffDays }; // i18n-allow: uz fallback until remaining keys merge
  }
  if (diffDays === 0) {
    return { text: billingT('remaining.superAdmin.expiresToday', undefined, 'Bugun tugaydi'), color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/30', isUrgent: true, days: 0 }; // i18n-allow: uz fallback until remaining keys merge
  }
  if (diffDays <= 7) {
    return { text: billingT('remaining.superAdmin.daysLeft', { days: diffDays }, `${diffDays} kun qoldi`), color: 'text-amber-300', bg: 'bg-amber-500/10 border-amber-500/20', isUrgent: true, days: diffDays }; // i18n-allow: uz fallback until remaining keys merge
  }
  if (diffDays <= 15) {
    return { text: billingT('remaining.superAdmin.daysLeft', { days: diffDays }, `${diffDays} kun qoldi`), color: 'text-teal-300', bg: 'bg-teal-500/10 border-teal-500/20', isUrgent: false, days: diffDays }; // i18n-allow: uz fallback until remaining keys merge
  }
  if (diffDays <= 30) {
    return { text: billingT('remaining.superAdmin.daysLeft', { days: diffDays }, `${diffDays} kun qoldi`), color: 'text-teal-300', bg: 'bg-teal-500/10 border-teal-500/20', isUrgent: false, days: diffDays }; // i18n-allow: uz fallback until remaining keys merge
  }
  const months = Math.floor(diffDays / 30);
  const remainingDays = diffDays % 30;
  return {
    text: remainingDays > 0
      ? billingT('remaining.superAdmin.monthsDaysLeft', { months, days: remainingDays }, `${months} oy ${remainingDays} k`) // i18n-allow: uz fallback until remaining keys merge
      : billingT('remaining.superAdmin.monthsLeft', { months }, `${months} oy`), // i18n-allow: uz fallback until remaining keys merge
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10 border-emerald-500/20',
    isUrgent: false,
    days: diffDays,
  };
}

/** Missing date stays "overdue" so the action list still flags never-paid termed clinics. */
export function isPaymentOverdue(lastPaymentStr, now = new Date()) {
  if (!lastPaymentStr) return true;
  const last = parseDay(lastPaymentStr);
  if (!last) return true;
  return Math.abs(daysBetween(last, now)) > 30;
}

export function isPaymentStale(lastPaymentStr, now = new Date()) {
  if (!lastPaymentStr) return false;
  return isPaymentOverdue(lastPaymentStr, now);
}

export function resolveLifecycle(clinic, now = new Date()) {
  const explicit = clinic?.subscription_status || '';
  const expiry = parseDay(clinic?.expires_at);
  const trialEnd = parseDay(clinic?.trial_ends_at);
  const today = startOfDay(now);
  const days = expiry ? daysBetween(today, expiry) : null;
  const expiredByDate = days !== null && days < 0;
  const trialStillOpen = Boolean(trialEnd && trialEnd >= today);
  const trialWindowClosed = explicit === 'trialing' && trialEnd && trialEnd < today;
  const canceled = isCanceledSubscription(clinic);

  if (explicit === 'expired' || clinic?.status === 'Expired' || expiredByDate || trialWindowClosed) {
    return { ...LIFECYCLE_META.expired, trial: explicit === 'trialing' || trialWindowClosed, days, canceled };
  }

  if (canceled) {
    const fromTrial = String(clinic?.canceled_from_status || '').toLowerCase() === 'trialing'
      || explicit === 'trialing';
    return { ...LIFECYCLE_META.canceled, trial: fromTrial, days, canceled: true };
  }

  const markedTrial = explicit === 'trialing' || (trialStillOpen && explicit !== 'active' && explicit !== 'past_due' && explicit !== 'expired' && !canceled);
  if (markedTrial && (trialStillOpen || !trialEnd)) {
    const trialDays = trialEnd ? daysBetween(today, trialEnd) : days;
    if (trialDays !== null && trialDays >= 0 && trialDays <= 7) {
      return { ...LIFECYCLE_META.expiring, label: billingT('remaining.superAdmin.lifeTrialExpiring', undefined, 'Sinov tugayapti'), trial: true, days: trialDays }; // i18n-allow: uz fallback until remaining keys merge
    }
    return { ...LIFECYCLE_META.trialing, trial: true, days: trialDays ?? days };
  }

  const neverPaidTerm = !clinic?.last_payment_date && days !== null && days >= 0;
  const stale = explicit !== 'active' && explicit !== 'trialing' && (isPaymentStale(clinic?.last_payment_date, now) || neverPaidTerm);
  // Muddat kelajakda (expires_at > bugun) bo'lsa klinika to'langan — Qarzdor emas.
  if (explicit === 'past_due' || stale) {
    if (days === null || days === 0) {
      return { ...LIFECYCLE_META.past_due, days };
    }
  }

  if (days !== null && days >= 0 && days <= 7) {
    return { ...LIFECYCLE_META.expiring, days };
  }

  if (clinic?.status && clinic.status !== 'Active') {
    return { ...LIFECYCLE_META.expired, label: billingT('remaining.superAdmin.lifeInactive', undefined, 'Nofaol'), days }; // i18n-allow: uz fallback until remaining keys merge
  }

  return { ...LIFECYCLE_META.active, days };
}

export function extendExpiry(currentExpiry, days, now = new Date()) {
  const today = startOfDay(now);
  const current = parseDay(currentExpiry);
  const base = current && current > today ? current : today;
  const next = new Date(base.getTime());
  next.setDate(next.getDate() + Number(days || 0));
  return formatDay(next);
}

/** Real calendar months. 31 Jan + 1 month = 28/29 Feb. */
export function addCalendarMonths(currentExpiry, months, now = new Date()) {
  const today = startOfDay(now);
  const current = parseDay(currentExpiry);
  const base = current && current > today ? current : today;
  const y = base.getFullYear();
  const m = base.getMonth() + Number(months || 0);
  const d = base.getDate();
  const last = new Date(y, m + 1, 0).getDate();
  return formatDay(new Date(y, m, Math.min(d, last)));
}

export function webhookStatusFor(clinic, method) {
  if (method === 'manual' || method === 'mock' || !method) return 'not_required';
  if (method === 'payme') return clinic?.payme_merchant_id ? 'received' : 'not_configured';
  if (method === 'click') return (clinic?.click_service_id || clinic?.click_merchant_id) ? 'received' : 'not_configured';
  return 'not_required';
}

export function buildPaymentEntry({ clinic, amount, method, periodDays, status = 'paid', note = '', now = new Date() }) {
  const webhook = webhookStatusFor(clinic, method);
  const days = Number(periodDays) || 0;
  const date = formatDay(now);
  const paid = Number(amount) || 0;
  const safeMethod = METHOD_LABELS[method] ? method : 'manual';
  return {
    id: `pay_${now.getTime().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    clinic_id: clinic?.id || '',
    clinic_name: clinic?.name || clinic?.id || '',
    date,
    paidAt: date,
    amount: paid,
    amountUzs: paid,
    method: safeMethod,
    status,
    subscriptionStatus: status === 'paid' ? 'active' : status,
    orderId: null,
    period_days: days,
    period_label: days > 0 ? billingT('remaining.superAdmin.periodDays', { days }, `+${days} kun`) : '—', // i18n-allow: uz fallback until remaining keys merge
    webhook_status: webhook,
    note: note || (days > 0 ? billingT('remaining.superAdmin.noteSubscriptionDays', { days }, `Obuna +${days} kun`) : billingT('remaining.superAdmin.paymentAccepted', undefined, 'To\'lov qabul qilindi')), // i18n-allow: uz fallback until remaining keys merge
    created_at: now.toISOString(),
  };
}

function presentLedgerEntry(entry, clinic) {
  const date = entry.date || String(entry.paidAt || '').slice(0, 10);
  const amount = Number(entry.amount ?? entry.amountUzs ?? 0);
  const method = entry.method || 'manual';
  let status = entry.status;
  if (!status) {
    if (entry.subscriptionStatus === 'trialing') status = 'trial';
    else if (entry.subscriptionStatus === 'expired') status = 'failed';
    else status = 'paid';
  }
  const webhook = entry.webhook_status || (
    method === 'payme' || method === 'click'
      ? 'received'
      : (method === 'manual' || method === 'mock' || method === 'trial' ? 'not_required' : '')
  );
  return {
    ...entry,
    clinic_id: entry.clinic_id || clinic?.id || '',
    clinic_name: entry.clinic_name || clinic?.name || entry.clinic_id || '',
    date,
    paidAt: entry.paidAt || date,
    amount,
    amountUzs: Number(entry.amountUzs ?? amount) || 0,
    method,
    status,
    period_label: entry.period_label || entry.note || '—',
    webhook_status: webhook,
    created_at: entry.created_at || entry.paidAt || date,
  };
}

export function mergeLedgers(clinics, stored = []) {
  const map = new Map();
  const put = (entry, clinic) => {
    if (!entry || !entry.id) return;
    map.set(entry.id, presentLedgerEntry(entry, clinic));
  };
  (clinics || []).forEach((clinic) => {
    const rows = Array.isArray(clinic?.payment_ledger) ? clinic.payment_ledger : [];
    rows.forEach((entry) => put(entry, clinic));
  });
  (stored || []).forEach((entry) => put(entry, null));
  return Array.from(map.values()).sort((a, b) => String(b.created_at || b.date || '').localeCompare(String(a.created_at || a.date || '')));
}

export function readLedger(storage) {
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return [];
  try {
    const parsed = JSON.parse(store.getItem(LEDGER_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLedger(entries, storage) {
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return;
  try {
    store.setItem(LEDGER_STORAGE_KEY, JSON.stringify((entries || []).slice(0, 300)));
  } catch {
    // Backup JSON still carries the ledger if storage is full.
  }
}

export function stripAdminFields(clinic) {
  const copy = { ...clinic };
  delete copy.admin_password;
  delete copy.admin_username;
  delete copy.admin_name;
  return copy;
}

export function normalizeClinicBilling(form, now = new Date()) {
  const next = { ...form };
  const life = next.subscription_status || 'auto';
  if (life === 'auto') next.subscription_status = '';

  if (life === 'trialing') {
    if (!next.trial_ends_at) {
      const trialEnd = startOfDay(now);
      trialEnd.setDate(trialEnd.getDate() + 14);
      next.trial_ends_at = formatDay(trialEnd);
    }
    if (!next.expires_at || next.expires_at > next.trial_ends_at) {
      next.expires_at = next.trial_ends_at;
    }
    if (next.status !== 'Inactive') next.status = 'Active';
    next.subscription_status = 'trialing';
  }

  if (life === 'expired') {
    const today = startOfDay(now);
    const expiry = parseDay(next.expires_at);
    if (!expiry || expiry >= today) {
      const yesterday = new Date(today.getTime());
      yesterday.setDate(yesterday.getDate() - 1);
      next.expires_at = formatDay(yesterday);
    }
    next.subscription_status = 'expired';
  }

  if (life === 'active') {
    next.subscription_status = 'active';
    if (next.status !== 'Inactive') next.status = 'Active';
  }

  if (life === 'past_due') next.subscription_status = 'past_due';

  if (life === 'canceled' || life === 'cancelled') {
    next.subscription_status = 'canceled';
    next.cancel_at_period_end = true;
    if (!next.canceled_at) next.canceled_at = new Date(now).toISOString();
  }

  if (life === 'active' || life === 'trialing' || life === 'past_due') {
    CANCEL_MARK_KEYS.forEach((key) => { delete next[key]; });
  }

  next.monthly_fee = Number(next.monthly_fee || 0);
  next.plan = next.plan === 'premium' || next.plan === 'klinika' // i18n-allow: stored plan id
    ? 'premium'
    : (next.plan === 'basic' || next.plan === 'start' ? 'basic' : 'pro');
  next.tariff = next.plan;
  if (!next.signup_source) next.signup_source = (next.tariff || next.email) ? 'landing' : 'manual';
  if (!next.payment_provider) {
    const method = next.payment_method;
    next.payment_provider = ['manual', 'payme', 'click', 'mock'].includes(method) ? method : 'manual';
  }
  return next;
}
