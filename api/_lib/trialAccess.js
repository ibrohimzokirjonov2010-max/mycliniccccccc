import { decodeExt } from './clinicExt.js';
import { addMonths, tashkentToday } from './dates.js';
import { normalizePlan, planPrice } from './plans.js';

export const SALES_STATUSES = ['Yangi', "Bog'lanildi", 'Tushuntirildi', "To'ladi", 'Rad etdi'];
export const ANNUAL_PAID_MONTHS = 10;
export const ANNUAL_GRANTED_MONTHS = 12;
export const MAX_MANUAL_MONTHS = 120;

export function clinicExt(clinic) {
  if (clinic?.ext && typeof clinic.ext === 'object') return clinic.ext;
  return decodeExt(clinic?.logo).ext || {};
}

export function subscriptionStatusOf(clinic) {
  const ext = clinicExt(clinic);
  return String(clinic?.subscription_status || ext.subscription_status || '').trim().toLowerCase();
}

export function isAnnualCycle(value) {
  return ['year', 'yearly', 'annual'].includes(String(value || '').trim().toLowerCase());
}

export function billingCycleOf(clinic) {
  const ext = clinicExt(clinic);
  return isAnnualCycle(clinic?.billing_cycle || clinic?.billing_period || ext.billing_cycle || ext.billing_period)
    ? 'year'
    : 'month';
}

export function paywallAmount(plan, cycle) {
  const monthly = planPrice(plan);
  return isAnnualCycle(cycle) ? monthly * ANNUAL_PAID_MONTHS : monthly;
}

/**
 * clinics.monthly_fee stores the amount charged each renewal period:
 * monthly plans keep the catalog monthly price; annual plans store 10 monthly prices.
 * SuperAdmin MRR divides an annual monthly_fee by 12.
 */
export function storedMonthlyFee(plan, cycle) {
  return paywallAmount(plan, cycle);
}

export function monthsGranted(cycle) {
  return isAnnualCycle(cycle) ? ANNUAL_GRANTED_MONTHS : 1;
}

/** Expired 14-day trial: Active clinic whose trial ended and was never converted to a paid plan. */
export function isExpiredTrialClinic(clinic, today = tashkentToday()) {
  if (!clinic || String(clinic.status || '') !== 'Active') return false;
  const exp = String(clinic.expires_at || '').slice(0, 10);
  if (!exp || exp >= today) return false;
  return subscriptionStatusOf(clinic) === 'trialing';
}

export function clinicBillingOnly(clinic, today = tashkentToday()) {
  return isExpiredTrialClinic(clinic, today);
}

export function remainingTrialDays(clinic, today = tashkentToday()) {
  const ext = clinicExt(clinic);
  const end = String(clinic?.trial_ends_at || ext.trial_ends_at || clinic?.expires_at || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  const endMs = Date.parse(`${end}T00:00:00Z`);
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  if (!Number.isFinite(endMs) || !Number.isFinite(todayMs)) return null;
  return Math.round((endMs - todayMs) / 86400000);
}

export function ownerPhoneFallback({ userPhone, clinic } = {}) {
  const ext = clinicExt(clinic);
  const candidates = [userPhone, clinic?.phone, clinic?.owner_phone, ext.phone, ext.owner_phone];
  for (const value of candidates) {
    const phone = String(value || '').trim();
    if (phone) return phone;
  }
  return '';
}

export function ownerNameFallback({ userName, clinic } = {}) {
  const ext = clinicExt(clinic);
  const candidates = [userName, clinic?.doctor_name, ext.doctor_name, clinic?.name];
  for (const value of candidates) {
    const name = String(value || '').trim();
    if (name) return name;
  }
  return '';
}

export function salesStatusOf(clinic) {
  const raw = String(clinic?.sales_status || clinicExt(clinic).sales_status || 'Yangi').trim();
  return SALES_STATUSES.includes(raw) ? raw : 'Yangi';
}

export function salesNoteOf(clinic) {
  return String(clinic?.sales_note || clinicExt(clinic).sales_note || '').trim().slice(0, 300);
}

export function calendarExpiry(currentExpiry, months, today = tashkentToday()) {
  const n = Math.max(1, Math.min(MAX_MANUAL_MONTHS, Math.round(Number(months) || 0)));
  const cur = String(currentExpiry || '').slice(0, 10);
  const base = cur && cur > today ? cur : today;
  return addMonths(base, n);
}

export function normalizeSalesStatus(value) {
  const raw = String(value || '').trim();
  return SALES_STATUSES.includes(raw) ? raw : '';
}

export function paywallPlan(plan) {
  return normalizePlan(plan);
}
