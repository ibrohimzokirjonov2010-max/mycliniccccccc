import assert from 'node:assert/strict';
import test from 'node:test';
import { ledgerForPatient, planLedgerRows, receiptLedger } from './paymentDebt.js';
import { dedupePlansById, getPlanPayRows } from './paymentPlanServices.js';
import { earnsCommission, reconcileClinicIncome } from './clinicFinance.js';
import { bookingTimeWarning, canBookSlot } from './bookingHours.js';
import { formatClinicHoursLabel, resolveClinicHours } from './clinicHours.js';
import { formatClinicDate, formatClinicDateTime } from './clinicTime.js';
import { isAcceptedPlan } from './paymentDebt.js';

const patientId = 'patient-wsbjrnl73';

function plan(id, name, notes, created) {
  return {
    id,
    patient_id: patientId,
    name,
    status: 'Planned',
    total_price: 150000,
    paid_amount: id === 'treatmentplan-5kz0eeiuw' ? 125000 : 0,
    notes,
    created_date: created,
    services: [{ service_name: 'Kanal davolash (1 kanal)', price: 150000 }],
  };
}

const plans = [
  plan('treatmentplan-5kz0eeiuw', 'Davolash rejasi', '[TECH_DATA]{}[END_TECH]', '2026-12-05T09:22:48Z'),
  plan('treatmentplan-lixwkzdgj', 'Kanal davolash (1 kanal)', 'Uchrashuv orqali yaratilgan', '2026-12-05T09:23:49Z'),
  plan('treatmentplan-ei4xg1zc3', 'Kanal davolash (1 kanal)', 'Uchrashuv orqali yaratilgan', '2026-12-07T13:22:53Z'),
];

const history = [
  { id: 'debt', patient_id: patientId, type: 'Debt', amount: 150000, notes: 'Linked to Plan: treatmentplan-5kz0eeiuw', created_date: '2026-12-05T09:22:49Z' },
  { id: 'in50', patient_id: patientId, type: 'Income', amount: 50000, category: 'Treatment', created_date: '2026-12-05T09:23:14Z' },
  { id: 'in30a', patient_id: patientId, type: 'Income', amount: 30000, category: 'Treatment', created_date: '2026-12-05T12:07:46Z' },
  { id: 'in30b', patient_id: patientId, type: 'Income', amount: 30000, category: 'Treatment', created_date: '2026-12-07T13:12:58Z' },
  { id: 'adv10', patient_id: patientId, type: 'Income', amount: 10000, category: "Avans to'lovi", notes: 'Bemor avans depoziti', created_date: '2026-12-07T13:13:41Z' },
];

const pay5 = {
  id: 'pay5',
  patient_id: patientId,
  type: 'Income',
  amount: 5000,
  category: 'Treatment',
  created_date: '2026-12-07T15:16:04Z',
};

const adv5 = {
  id: 'adv5',
  patient_id: patientId,
  type: 'Income',
  amount: 5000,
  category: "Oldindan to'lov",
  notes: 'Bemor avans depoziti',
  created_date: '2026-12-07T15:17:16Z',
};

test('TEST DocAdded: only the non-appointment plan is accepted, debt is 35 000', () => {
  const afterPay = receiptLedger(history, plans, patientId, pay5);
  assert.equal(afterPay.debt, 35000);
  assert.equal(afterPay.paid, 115000);
  assert.equal(afterPay.deposit, 10000);

  const afterAdvance = receiptLedger([...history, pay5], plans, patientId, adv5);
  assert.equal(afterAdvance.debt, 35000);
  assert.equal(afterAdvance.paid, 115000);
  assert.equal(afterAdvance.deposit, 15000);

  const rows = planLedgerRows(plans, [...history, pay5, adv5]);
  assert.equal(rows[0].accepted, true);
  assert.equal(rows[0].paid, 115000);
  assert.equal(rows[0].debt, 35000);
  assert.equal(rows[1].accepted, false);
  assert.equal(rows[1].debt, 0);
  assert.equal(rows[2].debt, 0);
  const footerDebt = rows.reduce((sum, row) => sum + row.debt, 0);
  assert.equal(footerDebt, ledgerForPatient([...history, pay5, adv5], plans, patientId).debt);
});

test('a receipt built from the new row alone shows Qoldiq 0; the saved ledger does not', () => {
  const empty = receiptLedger([], [], patientId, pay5);
  assert.equal(empty.debt, 0);
  assert.equal(empty.deposit, 0);
  const saved = receiptLedger(history, plans, patientId, pay5);
  assert.equal(saved.debt, 35000);
  assert.equal(saved.deposit, 10000);
  const advanceOnly = receiptLedger([], [], patientId, adv5);
  assert.equal(advanceOnly.deposit, 5000);
  const advanceLedger = receiptLedger([...history, pay5], plans, patientId, adv5);
  assert.equal(advanceLedger.deposit, 15000);
});

test('Hisoblar does not count the 15 000 advance as plan paid', () => {
  const before = planLedgerRows(plans, [...history, pay5, adv5]);
  const first = before.find((row) => row.plan.id === 'treatmentplan-5kz0eeiuw');
  assert.equal(first.paid, 115000);
  assert.equal(first.debt, 35000);
  assert.notEqual(first.paid, 130000);
  const extra = {
    id: 'pay5b',
    patient_id: patientId,
    type: 'Income',
    amount: 5000,
    category: 'Treatment',
    created_date: '2026-12-07T16:00:00Z',
  };
  const after = planLedgerRows(plans, [...history, pay5, adv5, extra]);
  const next = after.find((row) => row.plan.id === 'treatmentplan-5kz0eeiuw');
  assert.equal(next.paid, 120000);
  assert.equal(next.debt, 30000);
  assert.notEqual(next.paid, 135000);
  assert.equal(ledgerForPatient([...history, pay5, adv5, extra], plans, patientId).paid, 120000);
});

test('the payment dialog lists each plan once and does not count the advance as paid', () => {
  const doubled = [...plans, { ...plans[0] }];
  assert.equal(dedupePlansById(doubled).length, 3);
  const rows = getPlanPayRows(doubled, [...history, pay5]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].plan.id, 'treatmentplan-5kz0eeiuw');
  const first = rows.find((row) => row.plan.id === 'treatmentplan-5kz0eeiuw');
  assert.equal(first.paid, 115000);
  assert.equal(first.remaining, 35000);
});

test('the payment dialog ignores stored paid_amount when an advance is unallocated', () => {
  const extra = {
    id: 'pay5b',
    patient_id: patientId,
    type: 'Income',
    amount: 5000,
    category: 'Treatment',
    created_date: '2026-12-07T16:00:00Z',
  };
  const dirty = plans.map((row) => (
    row.id === 'treatmentplan-5kz0eeiuw' ? { ...row, paid_amount: 130000 } : row
  ));
  const loaded = [...history, pay5, adv5, extra];
  const rows = getPlanPayRows(dirty, loaded);
  const first = rows.find((row) => row.plan.id === 'treatmentplan-5kz0eeiuw');
  assert.equal(first.paid, 120000);
  assert.equal(first.remaining, 30000);
  assert.notEqual(first.remaining, 20000);
  const early = getPlanPayRows(dirty, []);
  const earlyFirst = early.find((row) => row.plan.id === 'treatmentplan-5kz0eeiuw');
  assert.equal(earlyFirst.paid, 0);
  assert.notEqual(earlyFirst.paid, 130000);
  assert.notEqual(earlyFirst.remaining, 20000);
  assert.equal(getPlanPayRows(dirty, null).length, 0);
});

test('Saturday 19:00 is outside clinic hours when the doctor has no stored schedule', () => {
  const clinic = { start: 9, end: 18 };
  const warning = bookingTimeWarning(null, '2026-12-12', '19:00', clinic);
  assert.match(warning, /Klinika ish vaqti/);
  assert.equal(canBookSlot({ workingHours: null, date: '2026-12-12', time: '19:00', clinic }).ok, false);
  assert.equal(canBookSlot({ workingHours: null, date: '2026-12-12', time: '10:00', clinic }).ok, true);
  const wideDoctor = { 6: { active: true, start: '09:00', end: '20:00' } };
  assert.equal(bookingTimeWarning(wideDoctor, '2026-12-12', '19:00', clinic), '');
  assert.match(bookingTimeWarning(wideDoctor, '2026-12-12', '20:00', clinic), /Ish vaqti/);
});

test('clinic hours have one default and a saved calendar window wins over the public sentence', () => {
  const fallback = resolveClinicHours({});
  assert.equal(fallback.start, 9);
  assert.equal(fallback.end, 18);
  assert.equal(fallback.label, formatClinicHoursLabel(9, 18));
  const saved = resolveClinicHours({
    calendar_start_hour: 8,
    calendar_end_hour: 20,
    working_hours: 'Du–Sha: 09:00–18:00',
  });
  assert.equal(saved.start, 8);
  assert.equal(saved.end, 20);
  assert.equal(saved.label, 'Du–Sha: 08:00–20:00');
});

test('report income for Demo Admin stays in Biriktirilmagan, same split as payroll', () => {
  const doctor = { id: 'zafar', name: 'Dr. Zafar', role: 'doctor' };
  const admin = { id: 'user-3', name: 'Demo Admin', role: 'admin' };
  assert.equal(earnsCommission(admin), false);
  assert.equal(earnsCommission(doctor), true);
  const payments = [
    { type: 'Income', amount: 16933000 },
    { type: 'Income', amount: 500000, doctor_id: 'user-3', doctor_name: 'Demo Admin' },
  ];
  const earners = [doctor, admin].filter(earnsCommission);
  const split = reconcileClinicIncome(payments, earners, earners);
  assert.equal(split.unassigned, 17433000);
  assert.equal(split.assigned, 0);
});

test('a lab due date ISO instant renders as DD.MM.YYYY', () => {
  assert.equal(formatClinicDate('2026-12-20T00:00:00+00:00'), '20.12.2026');
});

test('00:30 and 04:59 Tashkent stay on that calendar day', () => {
  assert.equal(formatClinicDate('2026-12-07T19:30:00.000Z'), '08.12.2026');
  assert.equal(formatClinicDateTime('2026-12-07T19:30:00.000Z'), '08.12.2026 00:30');
  assert.equal(formatClinicDate('2026-12-07T23:59:00.000Z'), '08.12.2026');
  assert.equal(formatClinicDateTime('2026-12-07T23:59:00.000Z'), '08.12.2026 04:59');
  assert.equal(formatClinicDate('2026-12-08'), '08.12.2026');
});

test('a planned implant is payable debt and an unstarted visit plan is not', () => {
  const visit = plans[1];
  assert.equal(isAcceptedPlan(visit), false);
  assert.equal(getPlanPayRows([visit], history).length, 0);
  const implant = {
    id: 'implant-plan',
    patient_id: patientId,
    name: 'Implantlar',
    status: 'planned',
    total_price: 1800000,
    notes: '[implant:imp-1] Implant rejasi',
    services: [{ service_name: 'Implant', price: 1800000, status: 'planned', implant_id: 'imp-1' }],
  };
  assert.equal(isAcceptedPlan(implant), true);
  const started = { ...implant, status: 'in_progress', services: [{ ...implant.services[0], status: 'completed', completed: true }] };
  assert.equal(isAcceptedPlan(started), true);
  const cancelled = { ...implant, status: 'cancelled' };
  assert.equal(isAcceptedPlan(cancelled), false);
});
