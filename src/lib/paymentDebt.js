import { withOncePricing } from './toothPlanCharge.js';
import { allocatePaymentsToPlans } from './planPaymentAllocation.js';
import { isImplantPlan } from './implantPlanModel.js';

/**
 * Debt rule — the only balance the card, plans tab, payment dialog,
 * Qarzlar page, and dashboard may show.
 *
 *   debt = sum(total_price of accepted plans)
 *        − allocated payments
 *        + refunds
 *        − discounts that are not already inside the plan price
 *
 * Accepted plan: not cancelled, rejected, or draft. A plan created from an
 * appointment counts only after the visit has started (in progress / completed).
 *
 * Allocated payment: an Income that is not an unallocated deposit.
 * A deposit (advance / "Oldindan to'lov" / "Avans") stays in `deposit`
 * and does not reduce debt until it is explicitly allocated
 * (`plan_id`, `allocates_debt`, or a note containing `[ALLOCATED]`).
 *
 * A Debt row is not added on top of an accepted plan. The plan total is
 * already the bill; adding the row again is what made one patient show
 * 70 000, 220 000, and 250 000 at the same time.
 */

const CANCELLED_PLAN = new Set(['cancelled', 'canceled', 'otkaz', 'draft', 'rejected', 'bekor']);
const STARTED_PLAN = new Set(['in progress', 'in_progress', 'completed', 'done', 'bajarildi', 'bajarilgan']);
const DEPOSIT_CATEGORY = /oldindan|avans|advance|depozit|deposit|предоплат|boshlang/i;

export function isAcceptedPlan(plan) {
  if (!plan) return false;
  const status = String(plan.status || '').trim().toLowerCase();
  if (CANCELLED_PLAN.has(status)) return false;
  const fromAppointment = String(plan.notes || '').includes('Uchrashuv orqali yaratilgan');
  if (fromAppointment && !STARTED_PLAN.has(status)) return false;
  if (isImplantPlan(plan) && !STARTED_PLAN.has(status)) {
    const startedLine = (plan.services || []).some((svc) => {
      const line = String(svc?.status || '').trim().toLowerCase();
      return svc?.completed === true || STARTED_PLAN.has(line);
    });
    if (!startedLine) return false;
  }
  return true;
}

export function isDepositPayment(payment) {
  const type = String(payment?.type || '').toLowerCase();
  if (type === 'deposit' || type === 'advance' || type === 'prepayment') return true;
  if (DEPOSIT_CATEGORY.test(String(payment?.category || ''))) return true;
  return /bemor avans depoziti|\[deposit\]/i.test(String(payment?.notes || ''));
}

/** A deposit reduces debt only after someone allocates it on purpose. */
export function isAllocatedDeposit(payment) {
  if (!isDepositPayment(payment)) return false;
  if (payment?.plan_id) return true;
  if (payment?.allocates_debt === true) return true;
  return /\[allocated\]/i.test(String(payment?.notes || ''));
}

export function isUnallocatedDeposit(payment) {
  return isDepositPayment(payment) && !isAllocatedDeposit(payment);
}

/** One running balance for desktop and mobile payments. */

function paymentSortKey(payment) {
  return String(payment?.created_at || payment?.created_date || (payment?.date ? `${payment.date}T00:00:00Z` : ''));
}

export function isLinkedPlanInternal(payment, type) {
  if (type !== 'debt' && type !== 'discount') return false;
  const notes = String(payment?.notes || '').toLowerCase();
  return Boolean(
    payment?.plan_id
    || notes.includes('linked to plan')
    || notes.includes('reja:')
    || notes.includes('avtomatik chegirma')
    || notes.includes('reja yangilandi')
  );
}

/**
 * Merge payment lists by id. Later groups win, so the rows just saved on screen
 * override a stale balance-cache snapshot that has not been refetched yet.
 */
export function unionPayments(...groups) {
  const byId = new Map();
  for (const group of groups) {
    for (const row of group || []) {
      if (!row) continue;
      const key = row.id || `${row.patient_id}|${row.created_date || row.date}|${row.amount}|${row.type}`;
      const prev = byId.get(key);
      byId.set(key, prev ? { ...prev, ...row } : row);
    }
  }
  return [...byId.values()];
}

/** Rows that belong on the payments list (not plan bookkeeping). */
export function isListedPayment(payment) {
  const type = String(payment?.type || 'Income').toLowerCase();
  if (isLinkedPlanInternal(payment, type)) return false;
  return type === 'income' || type === 'expense' || type === 'refund' || type === 'deposit' || type === 'advance';
}

/**
 * Start from the patient's treatment-plan total, then walk payments in time order.
 * Plan-linked debt and discount rows are bookkeeping and do not change the balance again.
 */
export function computePatientBalances(payments, treatmentPlans = []) {
  const byPatient = {};
  for (const payment of payments || []) {
    if (!payment?.patient_id) continue;
    if (!byPatient[payment.patient_id]) byPatient[payment.patient_id] = [];
    byPatient[payment.patient_id].push(payment);
  }

  const plansByPatient = {};
  for (const plan of withOncePricing(treatmentPlans || [])) {
    if (!plan?.patient_id || !isAcceptedPlan(plan)) continue;
    plansByPatient[plan.patient_id] = (plansByPatient[plan.patient_id] || 0) + (Number(plan.total_price) || 0);
  }

  const balances = {};
  const totals = {};

  for (const [patientId, rows] of Object.entries(byPatient)) {
    const sorted = [...rows].sort((a, b) => paymentSortKey(a).localeCompare(paymentSortKey(b)));
    const totalPlansPrice = plansByPatient[patientId] || 0;
    let runningDebt = totalPlansPrice > 0 ? totalPlansPrice : 0;
    let runningPaid = 0;
    let runningDiscount = 0;
    let runningDeposit = 0;

    for (const payment of sorted) {
      const type = String(payment.type || 'Income').toLowerCase();
      const amount = Math.abs(Number(payment.amount) || 0);
      const linked = isLinkedPlanInternal(payment, type);

      if (type === 'income' || type === 'deposit' || type === 'advance' || type === 'prepayment') {
        if (isUnallocatedDeposit(payment)) {
          runningDeposit += amount;
        } else {
          runningPaid += amount;
          runningDebt -= amount;
        }
      } else if (type === 'debt') {
        // Plan totals are the bill. A debt row on top of them was the 250 000 figure.
        if (totalPlansPrice === 0) runningDebt += amount;
      } else if (type === 'discount') {
        if (totalPlansPrice === 0 || !linked) {
          runningDiscount += amount;
          runningDebt = Math.max(0, runningDebt - amount);
        }
      } else if (type === 'refund') {
        runningDebt += amount;
        runningPaid = Math.max(0, runningPaid - amount);
      }

      balances[payment.id] = {
        debtAtTime: Math.max(0, runningDebt),
        creditAtTime: Math.max(0, -runningDebt),
        totalToPayAtTime: Math.max(0, runningDebt) + runningPaid,
      };
    }

    totals[patientId] = {
      currentDebt: Math.max(0, runningDebt),
      credit: Math.max(0, -runningDebt),
      totalPaid: runningPaid,
      totalDiscount: runningDiscount,
      deposit: runningDeposit,
    };
  }

  // A treatment plan with no payment rows is still money owed. The loop above
  // only visits patients who already have a payment, so those plans were dropped.
  for (const [patientId, planTotal] of Object.entries(plansByPatient)) {
    if (totals[patientId]) continue;
    totals[patientId] = {
      currentDebt: Math.max(0, planTotal),
      totalPaid: 0,
      totalDiscount: 0,
    };
  }

  return { balances, totals };
}

export function debtForPatient(payments, plans, patientId) {
  const { totals } = computePatientBalances(payments, plans);
  return Math.max(0, Number(totals?.[patientId]?.currentDebt) || 0);
}

/** Card, dialog, and Qarzlar read this object. Do not recompute beside it. */
export function ledgerForPatient(payments, plans, patientId) {
  const { totals } = computePatientBalances(payments, plans);
  const row = totals?.[patientId] || {};
  return {
    debt: Math.max(0, Number(row.currentDebt) || 0),
    paid: Math.max(0, Number(row.totalPaid) || 0),
    deposit: Math.max(0, Number(row.deposit) || 0),
    discount: Math.max(0, Number(row.totalDiscount) || 0),
    credit: Math.max(0, Number(row.credit) || 0),
  };
}

/** Receipt after save: the same ledger, including the row just written. */
export function receiptLedger(payments, plans, patientId, savedPayment) {
  return ledgerForPatient(unionPayments(payments, savedPayment ? [savedPayment] : []), plans, patientId);
}

/**
 * total_price is the price after discount. discount_amount and discount_percent
 * are the only stored discount fields. A missing field stays zero.
 */
export function planPriceParts(plan) {
  const discounted = Math.max(0, Number(plan?.total_price) || 0);
  const amount = Math.max(0, Number(plan?.discount_amount) || 0);
  const percent = Number(plan?.discount_percent);
  if (amount > 0) {
    const original = discounted + amount;
    return {
      original,
      discounted,
      discount: amount,
      percent: original > 0 ? Math.round((amount / original) * 100) : 0,
    };
  }
  if (Number.isFinite(percent) && percent > 0 && percent < 100 && discounted > 0) {
    const original = Math.round(discounted / (1 - percent / 100));
    return { original, discounted, discount: Math.max(0, original - discounted), percent };
  }
  return { original: discounted, discounted, discount: 0, percent: 0 };
}

/**
 * Plan total, paid, and remaining for one payment dialog.
 * original − discount = discounted. A stored total_paid of 0 is ignored.
 */
export function paymentDetailFigures(payments, plans, patientId) {
  const id = String(patientId || '');
  const ledger = ledgerForPatient(payments, plans, id);
  const parts = (plans || [])
    .filter((plan) => String(plan?.patient_id || '') === id)
    .map(planPriceParts);
  const original = parts.reduce((sum, part) => sum + part.original, 0);
  const discounted = parts.reduce((sum, part) => sum + part.discounted, 0);
  const discount = parts.reduce((sum, part) => sum + part.discount, 0);
  const percent = original > 0 && discount > 0 ? Math.round((discount / original) * 100) : 0;
  return {
    total: discounted,
    original,
    discounted,
    discount,
    percent,
    paid: ledger.paid,
    debt: ledger.debt,
  };
}

/**
 * One row per plan. Paid and debt come from the same allocation as the card.
 * A plan that is not accepted yet (appointment still planned) stays on screen
 * with debt 0 so it cannot inflate the plans-tab total.
 */
export function planLedgerRows(plans, payments, options = {}) {
  const priced = withOncePricing(plans || []);
  const { rows } = acceptedPlanBalances(priced, payments, options);
  const byId = new Map(rows.map((row) => [String(row.plan.id), row]));
  return priced.map((plan) => {
    const accepted = isAcceptedPlan(plan);
    const hit = byId.get(String(plan.id));
    const total = Number(plan.total_price) || 0;
    const paid = accepted && hit ? hit.paid : 0;
    const debt = accepted && hit ? hit.remaining : 0;
    return { plan, accepted, total, paid, debt };
  });
}

/**
 * Per-plan remaining under the same rule. Unallocated deposits are left out,
 * so a plan tab cannot show the gross prices as QARZ.
 */
export function acceptedPlanBalances(plans, payments, options = {}) {
  const accepted = (plans || []).filter(isAcceptedPlan);
  const paying = (payments || []).filter((payment) => !isUnallocatedDeposit(payment));
  return allocatePaymentsToPlans(accepted, paying, options);
}
