import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { summarizeClinicDebt } from './clinicFinance.js';
import { ledgerDebtByPatient, listDebtMatchesDetail } from './patientListDebt.js';
import { isAcceptedPlan, ledgerForPatient, storedPatientBalance } from './paymentDebt.js';
import {
  caseLevelOpenPlanSum,
  flattenPlanServices,
  toothChartPlannedSum,
} from './toothChartPlanSum.js';

const patientId = 'patient-f2c03e7a696545c5';

const startedPlan = {
  id: 'treatmentplan-5wxr1upqe',
  patient_id: patientId,
  name: 'Davolash rejasi',
  status: 'Planned',
  total_price: 7450000,
  services: [{ service_name: 'Plomba', price: 7450000, tooth_number: '11', status: 'planned' }],
};

const implantPlan = {
  id: 'treatmentplan-iinw7n9uf',
  patient_id: patientId,
  name: 'Implantlar',
  status: 'Planned',
  total_price: 19600000,
  tooth_number: '18, 27',
  notes: '[implant:implant-s3b1wua5o] Implant rejasi: 18, 27',
  services: [
    { service_name: 'Implant', tooth_number: '18', tooth: '18', price: 2000000, status: 'planned', implant_id: 'implant-s3b1wua5o' },
    { service_name: 'Implant', tooth_number: '27', tooth: '27', price: 2000000, status: 'planned', implant_id: 'implant-s3b1wua5o' },
    { service_name: 'Bone graft', tooth_number: '', tooth: '', price: 1200000, status: 'planned', implant_id: 'implant-s3b1wua5o' },
    { service_name: 'Ochiq sinus-lifting', tooth_number: '', tooth: '', price: 2500000, status: 'planned', implant_id: 'implant-s3b1wua5o' },
  ],
};

const payments = [
  { id: 'd1', patient_id: patientId, type: 'Debt', amount: 7450000, notes: 'Linked to Plan: treatmentplan-5wxr1upqe' },
  { id: 'i1', patient_id: patientId, type: 'Income', amount: 1440000, created_at: '2026-12-27T18:56:57Z' },
  { id: 'd2', patient_id: patientId, type: 'Debt', amount: 19600000, notes: 'Linked to Plan: treatmentplan-iinw7n9uf' },
];

test('a newly added planned implant plan is included in Qarzdorlik immediately', () => {
  const plans = [startedPlan, implantPlan];
  assert.equal(isAcceptedPlan(implantPlan), true);
  const ledger = ledgerForPatient(payments, plans, patientId);
  assert.equal(ledger.debt, 7450000 + 19600000 - 1440000);
  assert.equal(ledger.paid, 1440000);
  assert.deepEqual(storedPatientBalance(payments, plans, patientId), {
    total_paid: 1440000,
    total_debt: 25610000,
  });

  const list = listDebtMatchesDetail(payments, plans, patientId);
  assert.equal(list.detailDebt, 25610000);
  assert.equal(list.listDebt, 25610000);
  assert.equal(ledgerDebtByPatient(payments, plans)[patientId], 25610000);

  const clinic = summarizeClinicDebt(
    [{ id: patientId, full_name: 'Zokirjon Abdulaziz', status: 'Active', total_debt: 6010000 }],
    payments,
    plans,
  );
  assert.equal(clinic.byPatient[patientId], 25610000);
  assert.equal(clinic.totalDebt, 25610000);
});

test('implant Debt rows are not added on top of the accepted implant plan', () => {
  const plans = [startedPlan, implantPlan];
  const debtRows = payments.filter((row) => row.type === 'Debt').reduce((sum, row) => sum + row.amount, 0);
  assert.equal(debtRows, 27050000);
  const ledger = ledgerForPatient(payments, plans, patientId);
  assert.equal(ledger.debt, 25610000);
  assert.notEqual(ledger.debt, 25610000 + debtRows);
  assert.equal(storedPatientBalance(payments, plans, patientId).total_debt, ledger.debt);
});

test('case-level implant services are counted once in the tooth-chart plan sum', () => {
  const flat = flattenPlanServices(implantPlan);
  const caseLines = flat.filter((row) => !String(row.tooth_number || '').trim());
  assert.equal(caseLines.length, 2);
  assert.deepEqual(caseLines.map((row) => row.tooth_number), ['', '']);

  const toothLines = flat.filter((row) => String(row.tooth_number || '').trim());
  const toothOpenSum = toothLines.reduce((sum, row) => sum + Number(row.price || 0), 0);
  assert.equal(toothOpenSum, 4000000);
  assert.equal(caseLevelOpenPlanSum([implantPlan]), 3700000);
  assert.equal(toothChartPlannedSum([implantPlan], toothOpenSum), 7700000);
  assert.notEqual(toothChartPlannedSum([implantPlan], toothOpenSum), 4000000 + 3700000 * 2);

  const chart = readFileSync(new URL('../components/patients/ToothChartCard.jsx', import.meta.url), 'utf8');
  assert.match(chart, /caseLevelOpenPlanSum\(pricedPlans\)/);
  assert.match(chart, /add\(svc\.tooth_number, entry\)/);
  assert.doesNotMatch(chart, /add\(svc\.tooth_number \|\| plan\.tooth_number, entry\)/);
});

test('visit debt uses the same ledger as the patient card', () => {
  const plans = [startedPlan, implantPlan];
  const ledger = ledgerForPatient(payments, plans, patientId);
  const debtRows = payments
    .filter((row) => row.type === 'Debt')
    .reduce((sum, row) => sum + row.amount, 0);
  assert.equal(ledger.debt, 25610000);
  assert.notEqual(ledger.debt + debtRows, ledger.debt);

  const visit = readFileSync(new URL('./visitFlow.js', import.meta.url), 'utf8');
  assert.match(visit, /ledgerForPatient\(pays \|\| \[\], plans \|\| \[\], patientId\)/);
  assert.match(visit, /storedPatientBalance/);
  assert.doesNotMatch(visit, /debts > 0/);
  assert.doesNotMatch(visit, /type\?\.toLowerCase\(\) === t/);
});

test('cancelled implant plans and unstarted appointment plans stay out of debt', () => {
  assert.equal(isAcceptedPlan({ ...implantPlan, status: 'cancelled' }), false);
  assert.equal(isAcceptedPlan({ ...implantPlan, status: 'draft' }), false);
  assert.equal(isAcceptedPlan({
    id: 'visit-plan',
    patient_id: patientId,
    status: 'Planned',
    total_price: 150000,
    notes: 'Uchrashuv orqali yaratilgan',
    services: [{ service_name: 'Kanal', price: 150000, status: 'Pending' }],
  }), false);
});
