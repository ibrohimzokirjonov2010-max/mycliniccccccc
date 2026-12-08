import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { paymentDetailFigures } from './paymentDebt.js';

test('paid, debt, and the plan total come from one ledger', () => {
  const plans = [{
    id: 'pl1',
    patient_id: 'p1',
    status: 'in_progress',
    total_price: 16061000,
    services: [{ name: 'Implant', price: 16061000, status: 'completed' }],
  }];
  const payments = [{
    id: 'pay1',
    patient_id: 'p1',
    type: 'Income',
    amount: 13061000,
    date: '2026-12-01',
    notes: 'Linked to Plan: pl1',
  }];
  const figures = paymentDetailFigures(payments, plans, 'p1');
  assert.equal(figures.total, 16061000);
  assert.equal(figures.paid, 13061000);
  assert.equal(figures.debt, 3000000);
});

test('opening a payment performs no write', () => {
  const desktop = readFileSync(new URL('../pages/Payments.jsx', import.meta.url), 'utf8');
  const mobile = readFileSync(new URL('../pages/MobilePaymentsV2.jsx', import.meta.url), 'utf8');
  const open = desktop.slice(desktop.indexOf('const openPaymentDetail'), desktop.indexOf('const handleShowInvoice'));
  assert.equal(open.includes('.update('), false);
  assert.equal(open.includes('Patient.update'), false);
  const mobileOpen = mobile.slice(mobile.indexOf('if (!selectedPayment?.patient_id)'), mobile.indexOf('const [patientPlans'));
  assert.equal(mobileOpen.includes('.update('), false);
  for (const file of ['Implants.jsx', 'MobileImplants.jsx', 'ImplantDetail.jsx', 'PatientProfile.jsx']) {
    const source = readFileSync(new URL(`../pages/${file}`, import.meta.url), 'utf8');
    assert.equal(source.includes('backfillImplantPlans('), false, file);
  }
});
