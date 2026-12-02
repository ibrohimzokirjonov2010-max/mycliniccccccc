/** Shared validation used by the UI and mirrored by the SQL triggers. */

import { invalidFdiTokens } from './fdiTooth.js';

export function birthDateError(value, today = new Date()) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const day = raw.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "Tug'ilgan sana noto'g'ri";
  const now = new Date(today);
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (day > todayKey) return "Tug'ilgan sana kelajakda bo'lishi mumkin emas";
  return '';
}

export function servicePriceError(price) {
  const n = Number(price);
  if (!Number.isFinite(n) || n <= 0) return "Xizmat narxi 0 bo'lishi mumkin emas";
  return '';
}

export function emptyPlanError(services) {
  const rows = Array.isArray(services) ? services : [];
  const named = rows.filter((row) => String(row?.service_name || row?.name || '').trim());
  if (!named.length) return "Bo'sh xizmat bilan rejani saqlab bo'lmaydi";
  return '';
}

export function toothFieldError(value) {
  const bad = invalidFdiTokens(value);
  if (!bad.length) return '';
  return `Tish raqami noto'g'ri: ${bad.join(', ')}`;
}

/** Blank duration, or the stray "40M" placeholder, is 30 minutes. */
export function durationMinutes(value) {
  const text = String(value ?? '').trim();
  if (!text || /^40\s*m$/i.test(text)) return 30;
  const n = Number.parseInt(text, 10);
  if (!Number.isFinite(n) || n <= 0) return 30;
  return n;
}

export function positiveAmount(value) {
  return Math.abs(Number(value) || 0);
}

/** Sum of expense rows shown as a positive number. A stored minus sign is not a refund. */
export function expenseTotal(rows) {
  return (rows || []).reduce((sum, row) => sum + positiveAmount(row?.amount), 0);
}
