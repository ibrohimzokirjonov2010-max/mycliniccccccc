/**
 * One calculation for numbers that several CRM pages used to invent separately.
 * Patients/debts, payroll/expenses/staff, payments "this month", the dashboard
 * chart, marketing vs reklama, service departments, and subscription days.
 */
import { computePatientBalances } from './paymentDebt.js';
import { calendarWeekKeys, dateKeyOf, previousCalendarWeekKeys, tashkentToday } from './clinicTime.js';
import { MONEY_ABS_MAX } from './currencyLabel.js';
import { excludeTestRecords } from './testRecords.js';
import { translate } from './appTranslate.js';

export function isIncomePayment(payment) {
  return String(payment?.type || '').toLowerCase() === 'income';
}

export function matchStaff(record, staff) {
  if (!record || !staff?.length) return null;
  if (record.doctor_id != null && record.doctor_id !== '') {
    const found = staff.find((person) => String(person.id) === String(record.doctor_id));
    if (found) return found;
  }
  const name = String(record.doctor_name || '').trim();
  if (!name) return null;
  return staff.find((person) => {
    const label = String(person.name || person.full_name || '').trim();
    if (!label || label.length < 2) return false;
    return name === label || name.includes(label) || label.includes(name);
  }) || null;
}

export const FINANCE_LIST_LIMIT = 2000;

const REMOVED_PATIENT = new Set([
  'archived', 'archive', 'arxiv', 'deleted', 'removed', "o'chirilgan", 'ochirilgan', // i18n-allow: stored status alias
]);

export function isRemovedPatient(patient) {
  if (!patient) return true;
  if (patient.deleted_at || patient.is_deleted || patient.archived || patient.is_archived) return true;
  const status = String(patient.status || '').trim().toLowerCase();
  return REMOVED_PATIENT.has(status);
}

/**
 * Outstanding clinic debt.
 * Prefer the plan + payment balance. Fall back to the stored total_debt only
 * when that patient has neither. Negative stored balances (overpayments) are
 * not receivables, and archived/deleted patients are not on the book.
 */
export function summarizeClinicDebt(patients, payments, plans) {
  const { totals } = computePatientBalances(payments, plans);
  const rows = [];
  const byPatient = {};
  let totalDebt = 0;
  let totalPaid = 0;

  for (const patient of patients || []) {
    if (!patient?.id || isRemovedPatient(patient)) continue;
    const computed = totals[patient.id];
    const debt = computed
      ? Math.max(0, Number(computed.currentDebt) || 0)
      : Math.max(0, Number(patient.total_debt) || 0);
    const paid = computed
      ? Math.max(0, Number(computed.totalPaid) || 0)
      : Math.max(0, Number(patient.total_paid) || 0);
    byPatient[patient.id] = debt;
    if (debt <= 0) continue;
    totalDebt += debt;
    totalPaid += paid;
    rows.push({
      ...patient,
      real_debt: debt,
      real_paid: paid,
      total_debt: debt,
      total_paid: paid,
    });
  }

  rows.sort((a, b) => b.real_debt - a.real_debt);
  return { totalDebt, totalPaid, debtorCount: rows.length, rows, byPatient };
}

/** Payment's own rate when it is set; otherwise the staff rate. Never invent 30%. */
export function commissionRateOf(payment, staff) {
  const fromPayment = Number(payment?.commission_rate);
  if (Number.isFinite(fromPayment) && fromPayment > 0) return fromPayment;
  const fromStaff = Number(staff?.commission_rate ?? staff?.commission);
  if (Number.isFinite(fromStaff) && fromStaff > 0) return fromStaff;
  return 0;
}

export const COMMISSION_UNSET_LABEL = translate('settings.commissionUnset');

export function commissionUnsetLabel(language) {
  return translate('settings.commissionUnset', undefined, language);
}

/** Null, undefined, and blank are unset. An explicit 0 is a real rate. */
export function commissionRateSpecified(record) {
  if (!record) return false;
  const primary = record.commission_rate;
  const raw = primary == null || primary === '' ? record.commission : primary;
  return !(raw == null || raw === '');
}

/** Display for a doctor's own percentage. The number is commissionRateOf. */
export function commissionRateLabel(staff) {
  if (!commissionRateSpecified(staff)) {
    return { text: commissionUnsetLabel(), unset: true, rate: 0 };
  }
  const rate = commissionRateOf(null, staff);
  return { text: `${rate}%`, unset: false, rate };
}

/** Display for one payment's share rate. Unset doctor and payment stay at 0. */
export function paymentCommissionLabel(payment, staff) {
  const rate = commissionRateOf(payment, staff);
  if (!commissionRateSpecified(payment) && !commissionRateSpecified(staff)) {
    return { text: commissionUnsetLabel(), unset: true, rate: 0 };
  }
  return { text: `${rate}%`, unset: false, rate };
}

export function commissionShare(payment, staff) {
  if (!isIncomePayment(payment)) return 0;
  const amount = Number(payment?.amount) || 0;
  if (amount <= 0) return 0;
  return amount * (commissionRateOf(payment, staff) / 100);
}

export function sumCommission(payments, staffList) {
  let total = 0;
  for (const payment of payments || []) {
    if (!isIncomePayment(payment)) continue;
    const staff = matchStaff(payment, staffList);
    if (staff && !earnsCommission(staff)) continue;
    total += commissionShare(payment, staff);
  }
  return Math.round(total);
}

/** Doctors, and admins who actually treat, earn a share. Reception does not. */
export function earnsCommission(user) {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase();
  if (role === 'receptionist') return false;
  const name = String(user.name || user.full_name || '').trim().toLowerCase();
  if (name === 'demo admin' || name === 'administrator') return false;
  if (role === 'doctor' || role === 'admin') return true;
  const rate = Number(user.commission_rate ?? user.commission ?? 0);
  if (rate > 0) return true;
  const specialty = String(user.specialty || '').trim().toLowerCase();
  return Boolean(specialty && specialty !== 'receptionist');
}

/** Calendar day in Asia/Tashkent. Business `date` wins; created_* is only a fallback. */
export function paymentDayKey(payment) {
  if (!payment) return '';
  return dateKeyOf(payment.date) || dateKeyOf(payment.created_date) || dateKeyOf(payment.created_at) || '';
}

export function paymentMonthKey(payment) {
  return paymentDayKey(payment).slice(0, 7);
}

export function sumIncomeInMonth(payments, monthKey) {
  if (!monthKey) return 0;
  let total = 0;
  for (const payment of payments || []) {
    const type = String(payment?.type || 'income').toLowerCase();
    if (type !== 'income') continue;
    if (paymentMonthKey(payment) !== monthKey) continue;
    total += Number(payment.amount) || 0;
  }
  return total;
}

/** Client search. Server search falls back to the full list when a column is missing. */
export function paymentMatchesSearch(payment, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  const hay = [
    payment?.patient_name,
    payment?.category,
    payment?.service_name,
    payment?.notes,
    payment?.method,
    payment?.doctor_name,
    payment?.amount,
  ].join(' ').toLowerCase();
  return hay.includes(q);
}

/**
 * Clinic income split the payroll page must show.
 * Assigned = matched to someone on the payroll list.
 * Unassigned = no doctor id and no name match.
 * Outside = matched to a person who is not on that list (reception, inactive).
 */
export function reconcileClinicIncome(payments, payrollStaff, allStaff) {
  const onPayroll = new Set((payrollStaff || []).map((person) => String(person.id)));
  const directory = allStaff?.length ? allStaff : payrollStaff;
  let clinic = 0;
  let assigned = 0;
  let unassigned = 0;
  let outside = 0;
  for (const payment of payments || []) {
    if (!isIncomePayment(payment)) continue;
    const amount = Number(payment.amount) || 0;
    clinic += amount;
    const match = matchStaff(payment, directory);
    if (!match) unassigned += amount;
    else if (onPayroll.has(String(match.id))) assigned += amount;
    else outside += amount;
  }
  return {
    clinic: Math.round(clinic),
    assigned: Math.round(assigned),
    unassigned: Math.round(unassigned),
    outside: Math.round(outside),
  };
}

/** A missing date counts only in the all-time view. A real month never invents one. */
export function expenseInPeriod(expense, period, monthKey) {
  return recordInFinancePeriod(expense, { period: period === 'month' ? 'month' : period, monthKey });
}

/**
 * One period test for Reports and Expenses.
 * `date` is the business day (ISO or DD.MM.YYYY). created_at is not a substitute,
 * so a dotted December expense is not dropped by `slice(0, 7)`.
 */
export function recordInFinancePeriod(row, { period = 'all', monthKey = '', lastMonthKey = '', yearKey = '', from = '', to = '' } = {}) {
  const key = dateKeyOf(row?.date || '');
  if (period === 'all') return true;
  if (!key) return false;
  if (period === 'month' || period === 'this_month') return key.slice(0, 7) === monthKey;
  if (period === 'last_month') return key.slice(0, 7) === lastMonthKey;
  if (period === 'year') return key.slice(0, 4) === yearKey;
  if (period === 'custom') {
    if (from && key < from) return false;
    if (to && key > to) return false;
    return true;
  }
  return true;
}

/** Booked rows plus the shared reklama estimate. Both finance pages call this. */
export function financeExpenseTotal(expenses, { leads = [], hideEstimate = false } = {}) {
  const booked = (expenses || []).reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
  const adSpend = unifiedAdSpend({ leads, expenses });
  const extraAd = hideEstimate
    ? 0
    : Math.max(0, adSpend - bookedAdSpend(expenses));
  return { booked, extraAd, adSpend, totalExpense: booked + extraAd };
}

/** Distinct patients linked to one doctor by a payment or an appointment. */
export function doctorPatientIds(doctor, { payments = [], appointments = [], staff = [] } = {}) {
  if (!doctor?.id) return new Set();
  const directory = staff.length ? staff : [doctor];
  const ids = new Set();
  const take = (row) => {
    if (!row?.patient_id) return;
    const matched = matchStaff(row, directory);
    if (matched && String(matched.id) === String(doctor.id)) ids.add(String(row.patient_id));
  };
  for (const payment of payments || []) {
    if (!isIncomePayment(payment)) continue;
    take(payment);
  }
  for (const appointment of appointments || []) take(appointment);
  return ids;
}

/** Booked salary rows only. Accrued doctor share is not an expense until To'lash writes one. */
export function isPaidSalaryExpense(expense) {
  if (!expense || expense.synthetic) return false;
  const category = String(expense.category || '').toLowerCase();
  const text = `${expense.notes || ''} ${expense.description || ''} ${expense.custom_category || ''}`;
  if (/payroll-payout/i.test(text)) return true;
  return category === 'salary';
}

export function sumPaidSalary(expenses) {
  let total = 0;
  for (const expense of expenses || []) {
    if (!isPaidSalaryExpense(expense)) continue;
    total += Number(expense.amount) || 0;
  }
  return Math.round(total);
}

export function sumIncomeOnDay(payments, dayKey) {
  if (!dayKey) return 0;
  let total = 0;
  for (const payment of payments || []) {
    const type = String(payment?.type || 'income').toLowerCase();
    if (type !== 'income') continue;
    if (paymentDayKey(payment) !== dayKey) continue;
    const amount = Number(payment.amount) || 0;
    if (amount > MONEY_ABS_MAX) continue;
    total += amount;
  }
  return total;
}

/** One Mon–Sun series. The dashboard KPI and the chart both read this. */
export function weeklyRevenueSeries(payments, now = new Date()) {
  const week = calendarWeekKeys(now);
  const days = week.days.map((date) => ({
    date,
    revenue: sumIncomeOnDay(payments, date),
  }));
  const total = days.reduce((sum, day) => sum + day.revenue, 0);
  return { ...week, days, total };
}

export function previousWeekRevenue(payments, now = new Date()) {
  const week = previousCalendarWeekKeys(now);
  return week.days.reduce((sum, date) => sum + sumIncomeOnDay(payments, date), 0);
}

export function notifyFinanceChanged() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event('clinic-finance-changed'));
}

export function currentClinicMonth(now = new Date()) {
  return tashkentToday(now).slice(0, 7);
}

const AD_CATEGORIES = new Set(['marketing', 'reklama', 'ads', 'advertising', 'ad']);

export function isAdExpense(expense) {
  const category = String(expense?.category || '').trim().toLowerCase();
  if (AD_CATEGORIES.has(category)) return true;
  const text = `${expense?.custom_category || ''} ${expense?.description || ''}`.toLowerCase();
  return /reklama|marketing/.test(text);
}

export function bookedAdSpend(expenses) {
  return excludeTestRecords(expenses).reduce((sum, expense) => (
    sum + (isAdExpense(expense) ? Number(expense.amount) || 0 : 0)
  ), 0);
}

function platformOfSource(source) {
  const name = String(source || '').toLowerCase();
  if (name.includes('instagram') || name.includes('insta')) return 'Instagram';
  if (name.includes('google') || name.includes('site') || name.includes('sayt')) return 'Google';
  if (name.includes('telegram') || name.includes('tg')) return 'Telegram';
  if (name.includes('import') || name.includes('csv')) return 'CSV Import';
  return 'Facebook';
}

/** Same CPL model the marketing board used, with no demo campaigns when there are no leads. */
export function estimatedLeadAdSpend(leads) {
  const counts = {};
  for (const lead of excludeTestRecords(leads)) {
    const source = lead?.source || 'Facebook Ads';
    counts[source] = (counts[source] || 0) + 1;
  }
  const entries = Object.entries(counts);
  let total = 0;
  entries.forEach(([name, count], idx) => {
    const platform = platformOfSource(name);
    let baseCpl = 32000;
    if (platform === 'Instagram') baseCpl = 28000;
    else if (platform === 'Google') baseCpl = 45000;
    else if (platform === 'Telegram') baseCpl = 18000;
    else if (platform === 'Facebook') baseCpl = 25000;
    else baseCpl = 0;
    if (platform === 'CSV Import') {
      return;
    }
    const variation = ((idx * 7) % 15) - 7;
    const cpl = Math.round(baseCpl * (1 + variation / 100));
    total += count * cpl;
  });
  return total;
}

/**
 * Booked reklama expenses win. When none are booked, the marketing board's
 * lead spend is the figure both pages show, so Reklama is not stuck at 0.
 */
export function unifiedAdSpend({ leads, expenses } = {}) {
  const booked = bookedAdSpend(expenses);
  if (booked > 0) return booked;
  return estimatedLeadAdSpend(leads);
}

export function appointmentBucket(status) {
  const lower = String(status || '').trim().toLowerCase();
  if (['completed', 'done', 'bajarilgan', 'bajarildi', 'yakunlangan'].includes(lower)) return 'completed';
  if (lower === 'cancelled' || lower === 'canceled' || lower === 'bekor' || lower === 'bekor qilingan') return 'cancelled'; // i18n-allow: stored status alias
  if (lower.includes('no_show') || lower.includes('no-show') || lower.includes('noshow') || lower.includes('kelmagan')) return 'no_show';
  if (lower.includes('progress') || lower === 'qabulda' || lower === 'jarayonda') return 'in_progress';
  if (lower.includes('wait') || lower === 'kutilmoqda') return 'waiting';
  return 'scheduled';
}

export function summarizeAppointments(appointments) {
  const buckets = {
    completed: 0,
    scheduled: 0,
    in_progress: 0,
    cancelled: 0,
    no_show: 0,
    waiting: 0,
  };
  for (const row of appointments || []) {
    buckets[appointmentBucket(row?.status)] += 1;
  }
  return { buckets, total: (appointments || []).length };
}

/** One unit for the whole axis. "ming" was clipping to "min" in a narrow tick. */
export function formatRevenueAxis(value, seriesMax = 0) {
  const n = Number(value) || 0;
  const max = Math.max(Math.abs(n), Number(seriesMax) || 0);
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (max >= 1_000_000) {
    const mln = abs / 1_000_000;
    const text = mln >= 10 ? String(Math.round(mln)) : mln.toFixed(1).replace(/\.0$/, '');
    return `${sign}${text} mln`;
  }
  if (max >= 1000) return `${sign}${Math.round(abs / 1000)} ming`;
  return String(Math.round(n));
}

/** Zero revenue stays on the baseline. An empty series must not invent a million scale. */
export function revenueAxisDomain(values) {
  const max = Math.max(0, ...(values || []).map((value) => Number(value) || 0));
  if (max <= 0) return [0, 1];
  return [0, max];
}

/** Paid expiry wins. Trial is only used when no expiry was stored, so two countdowns cannot disagree. */
export function subscriptionEndRaw(clinic) {
  if (!clinic) return '';
  return clinic.expires_at || clinic.period_ends_at || clinic.trial_ends_at || '';
}

export function subscriptionRemainingDays(clinic, now = new Date()) {
  const raw = subscriptionEndRaw(clinic);
  if (!raw) return null;
  const match = String(raw).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  let end;
  if (match) {
    end = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  } else {
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return null;
    end = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((end.getTime() - today.getTime()) / 86400000);
}

/**
 * Departments the sidebar actually lists.
 * Blank names, inactive rows, and unused default placeholders are left out.
 * The same array feeds the KPI, so "11 bo'lim" cannot sit next to a list of 10.
 */
export function serviceCategoryList({
  order = [],
  defaults = [],
  dbCategories = [],
  services = [],
  normalize = (value) => String(value || '').trim(),
} = {}) {
  const norm = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return '';
    return String(normalize(raw) || '').trim();
  };
  const defaultKeys = new Set(defaults.map((item) => norm(item).toLowerCase()).filter(Boolean));
  const serviceKeys = new Set();
  for (const service of services || []) {
    const name = norm(service?.category);
    if (name) serviceKeys.add(name.toLowerCase());
  }
  const savedKeys = new Set();
  for (const row of dbCategories || []) {
    if (!row || row.is_active === false || row.archived || row.is_archived) continue;
    const name = norm(row.name);
    if (name) savedKeys.add(name.toLowerCase());
  }

  const seen = new Set();
  const names = [];
  const consider = (value, fromSavedOrder) => {
    const name = norm(value);
    if (!name) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    const hasServices = serviceKeys.has(key);
    const saved = savedKeys.has(key);
    const userMade = fromSavedOrder && !defaultKeys.has(key);
    if (!hasServices && !saved && !userMade) return;
    seen.add(key);
    names.push(name);
  };

  for (const item of order || []) consider(item, true);
  for (const item of defaults || []) consider(item, false);
  for (const row of dbCategories || []) {
    if (row?.is_active === false || row?.archived) continue;
    consider(row?.name, false);
  }
  for (const service of services || []) consider(service?.category, false);
  return names;
}
