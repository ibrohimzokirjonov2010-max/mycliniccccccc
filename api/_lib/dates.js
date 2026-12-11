/** Sana yordamchilari: barcha sanalar 'YYYY-MM-DD' (Asia/Tashkent kalendari, UTC+5). */
export const TRIAL_DAYS = 14;

export function tashkentToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/**
 * First charge calendar day: Tashkent today + 14.
 * UTC date is wrong between 00:00 and 05:00 Tashkent (that window is still the previous UTC day).
 */
export function trialEndDate(now = new Date(), days = TRIAL_DAYS) {
  return addDays(tashkentToday(now), days);
}

/** Due on the Tashkent calendar day stored in trial_ends_at / expires_at, and every day after. */
export function isTrialChargeDue(trialEndsAt, today) {
  const end = String(trialEndsAt || '').slice(0, 10);
  const day = String(today || '').slice(0, 10);
  return Boolean(end) && Boolean(day) && end <= day;
}

function parse(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(day || ''));
  if (!m) return null;
  return { y: Number(m[1]), mo: Number(m[2]), d: Number(m[3]) };
}

function fmt(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(day, n) {
  const p = parse(day);
  if (!p) return null;
  const date = new Date(Date.UTC(p.y, p.mo - 1, p.d));
  date.setUTCDate(date.getUTCDate() + Number(n || 0));
  return fmt(date);
}

/** Oy qo'shish (oy oxiridan oshib ketmaslik uchun: 31 yanvar + 1 oy = 28/29 fevral). */
export function addMonths(day, n) {
  const p = parse(day);
  if (!p) return null;
  const target = new Date(Date.UTC(p.y, p.mo - 1 + Number(n || 0), 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(p.d, lastDay));
  return fmt(target);
}
