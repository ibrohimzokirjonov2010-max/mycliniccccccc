import { base44 } from '@/api/base44Client';
import { allocateInvoicePayment } from '@/lib/invoiceAllocation';
import { ledgerForPatient, storedPatientBalance } from '@/lib/paymentDebt';
import { isDoneStatus } from '@/lib/planGroups';
import { tashkentToday } from '@/lib/clinicTime';
import { commissionRateOf, commissionRateSpecified } from '@/lib/clinicFinance';

const LOCKED_PATIENT = 'patient-y2ii8ynf2';
const todayIso = () => tashkentToday();

export const isServiceDone = (svc) => svc?.completed === true || isDoneStatus(svc?.status);
export const svcPrice = (svc) => Number(svc?.price || svc?.cost || 0) || 0;

/** Pending rows of the patient's open plans (supports nested `items`). */
export function pendingPlanRows(plans = []) {
  const rows = [];
  (plans || []).forEach((plan) => {
    const st = String(plan?.status || '').toLowerCase();
    if (['completed', 'cancelled', 'canceled'].includes(st)) return;
    (plan.services || []).forEach((svc, parent) => {
      if (Array.isArray(svc.items)) {
        svc.items.forEach((inner, item) => {
          if (!isServiceDone(inner)) rows.push({ plan, path: { parent, item }, svc: inner });
        });
      } else if (!isServiceDone(svc)) {
        rows.push({ plan, path: { parent, item: null }, svc });
      }
    });
  });
  return rows.map((r) => ({ ...r, key: `${r.plan.id}:${r.path.parent}:${r.path.item ?? ''}` }));
}

/** Discount share of one plan row (percent, or fixed amount pro-rata). */
export function rowDiscount(plan, price) {
  // Only the discount stored on THIS plan counts (pro-rata by price); percent is a fallback when no amount is stored.
  const amt = Number(plan?.discount_amount) || 0;
  if (!amt) {
    const pct = Number(plan?.discount_percent) || 0;
    return pct > 0 ? Math.floor(price * pct / 100) : 0;
  }
  const raw = (plan?.services || []).reduce((s, x) => s + (Array.isArray(x.items) ? x.items.reduce((a, b) => a + svcPrice(b), 0) : svcPrice(x)), 0);
  return raw > 0 ? Math.round(amt * price / raw) : 0;
}

/** Same rule as ToothChartCard.markDone: mark rows completed, close plan when all done. */
export async function markPlanRowsDone(rows) {
  const byPlan = new Map();
  rows.forEach((r) => {
    if (!byPlan.has(r.plan.id)) byPlan.set(r.plan.id, { plan: r.plan, paths: [] });
    byPlan.get(r.plan.id).paths.push(r.path);
  });
  for (const { plan, paths } of byPlan.values()) {
    const markRow = (svc) => ({ ...svc, status: 'completed', completed: true });
    const services = (plan.services || []).map((svc, index) => {
      if (Array.isArray(svc.items)) {
        return { ...svc, items: svc.items.map((inner, i) => (paths.some((p) => p.parent === index && p.item === i) ? markRow(inner) : inner)) };
      }
      return paths.some((p) => p.parent === index && p.item == null) ? markRow(svc) : svc;
    });
    const flat = services.flatMap((s) => (Array.isArray(s.items) ? s.items : [s]));
    const allDone = flat.every((row) => isServiceDone(row) || isDoneStatus(row.payment_status));
    await base44.entities.TreatmentPlan.update(plan.id, {
      services,
      status: allDone || services.length === 0 ? 'completed' : plan.status,
    });
  }
}

/** Same as ToothChartCard.appendLinesToActivePlan(completed): new completed plan + Debt record. */
export async function createDonePlan({ patient, doctor, lines }) {
  if (!patient?.id || patient.id === LOCKED_PATIENT || !lines.length) return null;
  const rows = lines.map((row) => ({ ...row, tooth: row.tooth_number, status: 'completed', completed: true }));
  const teeth = [...new Set(rows.map((r) => String(r.tooth_number || '').trim()).filter(Boolean))];
  const names = [...new Set(rows.map((r) => String(r.service_name || '').trim()).filter(Boolean))];
  const shown = names.slice(0, 2).join(', ') + (names.length > 2 ? ` +${names.length - 2} ta` : '');
  const total = rows.reduce((s, r) => s + svcPrice(r), 0);
  const plan = await base44.entities.TreatmentPlan.create({
    // i18n-allow: stored status value
    name: [shown || 'Davolash rejasi', teeth.length ? `· ${teeth.join(', ')}` : ''].filter(Boolean).join(' '),
    patient_id: patient.id,
    patient_name: patient.full_name || '',
    doctor_id: doctor?.id || '',
    doctor_name: doctor?.name || '',
    status: 'completed',
    priority: 'medium',
    tooth_number: teeth.join(', '),
    services: rows,
    total_price: total,
    discount_percent: 0,
    discount_amount: 0,
    // i18n-allow: stored status value
    notes: `Davolash rejasi: ${teeth.join(', ')}`,
    installment_plan: null,
  });
  if (total > 0 && plan?.id) {
    await base44.entities.Payment.create({
      patient_id: patient.id,
      patient_name: patient.full_name || '',
      doctor_id: doctor?.id || '',
      type: 'Debt',
      // i18n-allow: stored status value
      category: `Reja: ${teeth.join(', ')}`,
      amount: total,
      method: '—',
      date: todayIso(),
      notes: `Linked to Plan: ${plan.id}`,
    });
    await syncVisitPatientTotals(patient.id);
  }
  return plan;
}

/** Current debt, same ledger as the patient card, Qarzlar, and payment dialog. */
export async function currentPatientDebt(patientId) {
  const [plans, pays] = await Promise.all([
    base44.entities.TreatmentPlan.filter({ patient_id: patientId }, '-created_date', 50),
    base44.entities.Payment.filter({ patient_id: patientId }, '-date', 500),
  ]);
  const ledger = ledgerForPatient(pays || [], plans || [], patientId);
  return { debt: ledger.debt, paid: ledger.paid, plans: plans || [], payments: pays || [] };
}

/** Patient totals with the same ledger as the patient card. Debt rows are not added on top of plans. */
export async function syncVisitPatientTotals(patientId) {
  if (!patientId || patientId === LOCKED_PATIENT) return;
  const { plans, payments } = await currentPatientDebt(patientId);
  await base44.entities.Patient.update(patientId, storedPatientBalance(payments, plans, patientId));
}

/** Income save, mirroring MobilePaymentsV2.handleAddPayment (allocation + patient totals). */
export async function saveVisitIncome({ patient, doctor, amount, method, category, notes, planId }) {
  if (!patient?.id || patient.id === LOCKED_PATIENT) throw new Error('locked');
  const { debt, plans, payments } = await currentPatientDebt(patient.id);
  if (debt <= 0) throw new Error('no-debt');
  const value = Math.min(Number(amount) || 0, debt);
  if (value <= 0) throw new Error('amount');
  const created = await base44.entities.Payment.create({
    patient_id: patient.id,
    patient_name: patient.full_name || '',
    doctor_id: doctor?.id || null,
    commission_rate: doctor && commissionRateSpecified(doctor) ? commissionRateOf(null, doctor) : null,
    type: 'Income',
    amount: value,
    method,
    category: category || 'Treatment',
    date: todayIso(),
    notes: notes || '',
    receipt_url: null,
    debt_amount: Math.max(0, debt - value),
  });
  try {
    const slices = allocateInvoicePayment(plans, value, planId || '');
    for (const slice of slices) await base44.entities.TreatmentPlan.update(slice.id, { paid_amount: slice.paid_amount });
  } catch (err) { console.error('allocation failed', err); }
  const saved = {
    patient_id: patient.id,
    type: 'Income',
    amount: value,
    ...(created && typeof created === 'object' ? created : {}),
  };
  const balance = storedPatientBalance([...(payments || []), saved], plans, patient.id);
  await base44.entities.Patient.update(patient.id, balance);
  return { paid: value, debtAfter: balance.total_debt };
}
