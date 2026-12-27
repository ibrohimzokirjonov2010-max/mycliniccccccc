import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { computePatientBalances } from './paymentDebt.js';
import {
  clampWalkInPaidInput,
  filterWalkInServices,
  parseWalkInPaidAmount,
  walkInDebt,
  walkInServicesTotal,
} from './walkInBilling.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

const catalog = [
  { id: 's1', name: 'Konsultatsiya', price: 100000 },
  { id: 's2', name: 'Rentgen', price: 80000 },
  { id: 's3', name: 'Plomba', price: 250000 },
];

test('walk-in search matches partial service names and hides already selected rows', () => {
  assert.deepEqual(filterWalkInServices(catalog, 'k').map((row) => row.name), ['Konsultatsiya']);
  assert.deepEqual(filterWalkInServices(catalog, 'kons').map((row) => row.name), ['Konsultatsiya']);
  assert.deepEqual(filterWalkInServices(catalog, 'rent').map((row) => row.name), ['Rentgen']);
  assert.deepEqual(filterWalkInServices(catalog, 'rent', ['s2']).map((row) => row.name), []);
});

test('walk-in totals, partial pay, zero pay, and invalid amounts', () => {
  assert.equal(walkInServicesTotal(catalog.slice(0, 2)), 180000);
  assert.deepEqual(parseWalkInPaidAmount('', 180000), { ok: true, paid: 0, empty: true });
  assert.deepEqual(parseWalkInPaidAmount('0', 180000), { ok: true, paid: 0, empty: false });
  assert.deepEqual(parseWalkInPaidAmount('50 000', 180000), { ok: true, paid: 50000, empty: false });
  assert.equal(parseWalkInPaidAmount('-1', 180000).ok, false);
  assert.equal(parseWalkInPaidAmount('abc', 180000).reason, 'invalid');
  assert.equal(parseWalkInPaidAmount('180001', 180000).reason, 'exceeds');
  assert.equal(walkInDebt(180000, 50000), 130000);
  assert.equal(clampWalkInPaidInput('999999', 180000), '180000');
  assert.equal(clampWalkInPaidInput('nope', 180000), '');
});

test('plan total plus income leaves the unpaid remainder on the clinic ledger', () => {
  const plans = [{ id: 'plan-1', patient_id: 'p1', status: 'Planned', total_price: 180000, services: [] }];
  const payments = [
    { id: 'd1', patient_id: 'p1', type: 'Debt', amount: 180000, notes: 'Linked to Plan: plan-1', plan_id: 'plan-1' },
    { id: 'i1', patient_id: 'p1', type: 'Income', amount: 50000, notes: 'Linked to Plan: plan-1', plan_id: 'plan-1' },
  ];
  const { totals } = computePatientBalances(payments, plans);
  assert.equal(totals.p1.currentDebt, 130000);
  assert.equal(totals.p1.totalPaid, 50000);
});

test('Tezkor opens the full registration flow and keeps the Patients page wizard unchanged', () => {
  const host = read('../components/patients/QuickPatientModal.jsx');
  const flow = read('../components/patients/NewPatientFlow.jsx');
  const patients = read('../pages/Patients.jsx');
  const sidebar = read('../components/layout/Sidebar.jsx');
  const mobile = read('../components/layout/NativeMobileLayout.jsx');

  assert.match(host, /NewPatientFlow/);
  assert.match(host, /isWalkIn/);
  assert.match(host, /OPEN_QUICK_PATIENT_EVENT/);
  assert.doesNotMatch(host, /tezkor-plan-toggle/);

  assert.match(flow, /isWalkIn/);
  assert.match(flow, /WalkInIntakeSections/);
  assert.match(flow, /syncPatientBalance/);
  assert.match(flow, /type: 'Debt'/);
  assert.match(flow, /type: 'Income'/);
  assert.match(flow, /patientSaveLockRef/);

  assert.match(patients, /<NewPatientFlow/);
  assert.doesNotMatch(patients, /isWalkIn/);
  assert.match(sidebar, /openQuickPatient/);
  assert.match(mobile, /openQuickPatient/);
});
