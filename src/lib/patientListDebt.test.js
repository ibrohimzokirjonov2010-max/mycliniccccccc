import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { ledgerForPatient } from './paymentDebt.js';
import {
  applyListDebt,
  formatPatientListDebt,
  ledgerDebtByPatient,
  listDebtForPatient,
  listDebtMatchesDetail,
  summarizeListDebt,
} from './patientListDebt.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

test('list debt matches the patient card ledger, including the screenshot plan total', () => {
  const patientId = 'patient-91ef6e73e96f416d';
  const plans = [{
    id: 'treatmentplan-c5y8ps6x2',
    patient_id: patientId,
    status: 'Jarayonda',
    total_price: 3920000,
    services: [{ service_name: 'Donolik tishini olish', price: 600000, tooth_number: '38' }],
  }];
  const beforePay = listDebtMatchesDetail([], plans, patientId);
  assert.equal(beforePay.detailDebt, 3920000);
  assert.equal(beforePay.listDebt, 3920000);
  assert.equal(beforePay.match, true);

  const payments = [
    { id: 'p1', patient_id: patientId, type: 'Income', amount: 1200000, date: '2026-12-24' },
    { id: 'p2', patient_id: patientId, type: 'Income', amount: 480000, date: '2026-12-24' },
    { id: 'd1', patient_id: patientId, type: 'Debt', amount: 3920000, notes: 'Linked to Plan: treatmentplan-c5y8ps6x2' },
    { id: 'c1', patient_id: patientId, type: 'Discount', amount: 980000, notes: 'Avtomatik chegirma: Chegirma 20%' },
  ];
  const afterPay = listDebtMatchesDetail(payments, plans, patientId);
  assert.equal(afterPay.detailDebt, 2240000);
  assert.equal(afterPay.listDebt, ledgerForPatient(payments, plans, patientId).debt);
  assert.equal(afterPay.match, true);
});

test('stale stored total_debt does not win over a completed ledger', () => {
  const patient = { id: 'patient-gz3mj0b94', total_debt: 6811000 };
  const payments = [
    { id: 'in1', patient_id: patient.id, type: 'Income', amount: 6811000, date: '2026-12-01' },
  ];
  const plans = [{ id: 'plan-1', patient_id: patient.id, status: 'Completed', total_price: 6811000 }];
  const debtById = ledgerDebtByPatient(payments, plans);
  assert.equal(listDebtForPatient(patient, debtById), 0);
  assert.equal(applyListDebt([patient], debtById)[0].total_debt, 0);
  assert.equal(summarizeListDebt([patient], debtById).debtorCount, 0);
});

test('a planned implant is included with the started plan debt, without adding Debt rows twice', () => {
  const patientId = 'patient-akxmeoac6';
  const plans = [
    {
      id: 'plan-imp',
      patient_id: patientId,
      status: 'Planned',
      total_price: 1250000,
      notes: '[implant:imp-1]',
      services: [{ implant_id: 'imp-1', service_name: 'Implant', price: 1250000, status: 'planned' }],
    },
    {
      id: 'plan-small',
      patient_id: patientId,
      status: 'in_progress',
      total_price: 20000,
      services: [{ service_name: 'Plomba', price: 20000, status: 'completed' }],
    },
  ];
  const payments = [
    { id: 'd1', patient_id: patientId, type: 'Debt', amount: 1250000, notes: 'Linked to Plan: plan-imp' },
    { id: 'd2', patient_id: patientId, type: 'Debt', amount: 20000, notes: 'Linked to Plan: plan-small' },
  ];
  const pair = listDebtMatchesDetail(payments, plans, patientId);
  assert.equal(pair.detailDebt, 1270000);
  assert.equal(pair.listDebt, 1270000);
});

test('list formatting keeps the exact sum and hides a zero debt', () => {
  assert.equal(formatPatientListDebt(3920000), "Qarz: 3 920 000 so'm");
  assert.equal(formatPatientListDebt(3870000), "Qarz: 3 870 000 so'm");
  assert.equal(formatPatientListDebt(2240000), "Qarz: 2 240 000 so'm");
  assert.equal(formatPatientListDebt(43856000), "Qarz: 43 856 000 so'm");
  assert.equal(formatPatientListDebt(0), '');
  assert.equal(formatPatientListDebt(null), '');
  assert.doesNotMatch(formatPatientListDebt(3920000), /mln|mlrd|ming/);
});

test('Bemorlar lists read the ledger helper and do not round debt to mln', () => {
  const mobile = read('../pages/MobilePatientsV2.jsx');
  const desktop = read('../pages/Patients.jsx');
  const legacy = read('../pages/MobilePatients.jsx');
  assert.match(mobile, /ledgerDebtByPatient/);
  assert.match(mobile, /formatPatientListDebt/);
  assert.match(mobile, /listAllEntityRows/);
  assert.doesNotMatch(mobile, /compactSom/);
  assert.doesNotMatch(mobile, /mln so'm/);
  assert.match(desktop, /ledgerDebtByPatient/);
  assert.match(desktop, /listAllEntityRows\(base44\.entities\.Payment/);
  assert.doesNotMatch(desktop, /byPatient: \{\}/);
  assert.match(legacy, /formatPatientListDebt/);
});
