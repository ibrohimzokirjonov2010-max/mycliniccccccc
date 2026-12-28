/**
 * Display helpers for the To'lovlar board. Ledger math stays in paymentDebt.js.
 */
import { dateKeyOf, paymentBusinessValue } from './clinicTime.js';

export function clinicLedgerKpis(totals = {}) {
  let paid = 0;
  let debt = 0;
  for (const row of Object.values(totals || {})) {
    paid += Math.max(0, Number(row?.totalPaid) || 0);
    debt += Math.max(0, Number(row?.currentDebt) || 0);
  }
  return { paid, debt, billed: paid + debt };
}

export function paymentDebtValue(payment, patientBalances = {}, patients = []) {
  if (!payment) return 0;
  const fromBalance = patientBalances?.[payment.id]?.debtAtTime;
  if (fromBalance !== undefined && fromBalance !== null) return Math.max(0, Number(fromBalance) || 0);
  if (payment.debt_amount !== undefined && payment.debt_amount !== null) {
    return Math.max(0, Number(payment.debt_amount) || 0);
  }
  const patient = (patients || []).find((row) => String(row.id) === String(payment.patient_id));
  return Math.max(0, Number(patient?.total_debt) || 0);
}

export function patientInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  return parts.slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

export function paymentServiceCount(payment) {
  const raw = String(payment?.service_name || payment?.category || '').trim();
  if (!raw) return 1;
  const cleaned = raw
    .replace(/^(Muddatli to'lov:\s*|Boshlang'ich to'lov:\s*|Reja yangilandi:\s*|Reja:\s*)/i, '') // i18n-allow: stored category prefix match
    .replace(/\s*\(#\d+\)$/i, '')
    .replace(/\r?\n+/g, ', ')
    .replace(/\s+—\s+/g, ', ');
  const items = cleaned.split(',').map((item) => item.trim()).filter(Boolean);
  return Math.max(1, items.length);
}

export function lastPaymentDateLabel(payments = [], stampFn) {
  const rows = Array.isArray(payments) ? [...payments] : [];
  if (!rows.length || typeof stampFn !== 'function') return '';
  rows.sort((a, b) => dateKeyOf(paymentBusinessValue(b)).localeCompare(dateKeyOf(paymentBusinessValue(a))));
  const stamp = stampFn(rows[0]);
  return stamp?.date && stamp.date !== '—' ? stamp.date : '';
}
