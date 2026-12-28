import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { computePatientBalances } from './paymentDebt.js';
import {
  clampWalkInPaidInput,
  filterWalkInServices,
  findExactWalkInService,
  formatWalkInAmountDisplay,
  nextWalkInAmountInput,
  parseWalkInChargeAmount,
  parseWalkInPaidAmount,
  resolveWalkInQuickCharge,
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
  assert.deepEqual(filterWalkInServices(catalog, 'r').map((row) => row.name), ['Rentgen']);
  assert.deepEqual(filterWalkInServices(catalog, 'rent').map((row) => row.name), ['Rentgen']);
  assert.deepEqual(filterWalkInServices(catalog, 'rent', ['s2']).map((row) => row.name), []);
  assert.equal(findExactWalkInService(catalog, 'konsultatsiya')?.id, 's1');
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

function typeAmount(start, chunk) {
  let value = start;
  let caret = String(start || '').length;
  for (const ch of chunk) {
    const incoming = `${value.slice(0, caret)}${ch}${value.slice(caret)}`;
    const next = nextWalkInAmountInput(value, incoming, caret + ch.length, 'insertText');
    value = next.value;
    caret = next.caret;
  }
  return value;
}

function backspaceAmount(start) {
  const steps = [];
  let value = start;
  for (let i = 0; i < 24 && value; i += 1) {
    const incoming = value.slice(0, -1);
    const next = nextWalkInAmountInput(value, incoming, incoming.length, 'deleteContentBackward');
    value = next.value;
    steps.push(value);
  }
  return steps;
}

test('walk-in SUMMA groups thousands live and keeps the saved integer', () => {
  assert.equal(formatWalkInAmountDisplay(''), '');
  assert.equal(formatWalkInAmountDisplay('0'), '');
  assert.equal(formatWalkInAmountDisplay('000'), '');
  assert.equal(formatWalkInAmountDisplay('100000'), '100 000');
  assert.equal(formatWalkInAmountDisplay('1250000'), '1 250 000');
  assert.equal(formatWalkInAmountDisplay('80 000'), '80 000');
  assert.equal(typeAmount('', '100000'), '100 000');
  assert.equal(typeAmount('', '1250000'), '1 250 000');
  assert.equal(typeAmount('', '0'), '');
  assert.equal(typeAmount('', '0100'), '100');
  assert.deepEqual(backspaceAmount('100 000'), ['10 000', '1 000', '100', '10', '1', '']);
  const spaceBackspace = nextWalkInAmountInput('100 000', '100000', 3, 'deleteContentBackward');
  assert.equal(spaceBackspace.value, '10 000');
  const pasted = nextWalkInAmountInput('', '100000', 6, 'insertFromPaste');
  assert.equal(pasted.value, '100 000');
  assert.equal(parseWalkInChargeAmount(pasted.value).amount, 100000);
  assert.equal(resolveWalkInQuickCharge({
    serviceName: 'Anesteziya',
    amountRaw: '100 000',
    method: 'Cash',
  }).amount, 100000);
});

test('quick Xizmat + Summa is optional, editable, and defaults to a paid cash visit', () => {
  assert.deepEqual(parseWalkInChargeAmount(''), { ok: true, amount: 0, empty: true });
  assert.deepEqual(parseWalkInChargeAmount('200 000'), { ok: true, amount: 200000, empty: false });
  assert.equal(parseWalkInChargeAmount('abc').ok, false);

  assert.deepEqual(resolveWalkInQuickCharge({}), {
    ok: true, bill: false, name: '', amount: 0, paid: 0, method: 'Cash',
  });
  assert.equal(resolveWalkInQuickCharge({ serviceName: 'Konsultatsiya' }).reason, 'needAmount');
  assert.equal(resolveWalkInQuickCharge({ amountRaw: '100000' }).reason, 'needService');

  const cash = resolveWalkInQuickCharge({
    serviceName: 'Konsultatsiya',
    amountRaw: '80 000',
    method: 'Cash',
  });
  assert.equal(cash.bill, true);
  assert.equal(cash.amount, 80000);
  assert.equal(cash.paid, 80000);

  const debt = resolveWalkInQuickCharge({
    serviceName: 'Rentgen',
    amountRaw: '80000',
    method: 'Debt',
  });
  assert.equal(debt.paid, 0);
  assert.equal(debt.amount, 80000);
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

test('completed walk-in cash payment clears debt on the same ledger', () => {
  const plans = [{
    id: 'plan-1',
    patient_id: 'p1',
    status: 'completed',
    total_price: 100000,
    services: [{ service_name: 'Konsultatsiya', price: 100000, completed: true, status: 'completed' }],
  }];
  const payments = [
    { id: 'd1', patient_id: 'p1', type: 'Debt', amount: 100000, notes: 'Linked to Plan: plan-1', plan_id: 'plan-1' },
    { id: 'i1', patient_id: 'p1', type: 'Income', amount: 100000, notes: 'Linked to Plan: plan-1', plan_id: 'plan-1' },
  ];
  const { totals } = computePatientBalances(payments, plans);
  assert.equal(totals.p1.currentDebt, 0);
  assert.equal(totals.p1.totalPaid, 100000);
});

test('Tezkor opens a single registration screen and keeps the Patients page wizard unchanged', () => {
  const host = read('../components/patients/QuickPatientModal.jsx');
  const flow = read('../components/patients/NewPatientFlow.jsx');
  const intake = read('../components/patients/WalkInIntakeSections.jsx');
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
  assert.match(flow, /!walkIn && <div className="wizard-stepper-full/);
  assert.match(flow, /status: 'completed'/);
  assert.match(flow, /if \(walkIn\) \{\s*setStep\(1\);\s*onClose\?\.\(\);/s);
  assert.match(intake, /walkin-service-search/);
  assert.match(intake, /walkin-paid-amount/);
  assert.match(intake, /formatWalkInAmountDisplay/);
  assert.match(intake, /nextWalkInAmountInput/);
  assert.match(intake, /border border-slate-200/);
  assert.match(intake, /createPortal/);

  assert.match(patients, /<NewPatientFlow/);
  assert.doesNotMatch(patients, /isWalkIn/);
  assert.match(sidebar, /openQuickPatient/);
  assert.match(mobile, /openQuickPatient/);
});
