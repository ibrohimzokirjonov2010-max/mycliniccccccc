import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clinicLedgerKpis,
  patientInitials,
  paymentDebtValue,
  paymentServiceCount,
} from './paymentsBoardStats.js';

test('clinic KPI totals come from existing ledger rows', () => {
  const kpis = clinicLedgerKpis({
    p1: { totalPaid: 500000, currentDebt: 0 },
    p2: { totalPaid: 1200000, currentDebt: 800000 },
    p3: { totalPaid: 0, currentDebt: 560000 },
  });
  assert.equal(kpis.paid, 1700000);
  assert.equal(kpis.debt, 1360000);
  assert.equal(kpis.billed, 3060000);
});

test('payment debt prefers debtAtTime from computePatientBalances', () => {
  const debt = paymentDebtValue(
    { id: 'pay1', patient_id: 'p1', debt_amount: 10 },
    { pay1: { debtAtTime: 650000 } },
    [{ id: 'p1', total_debt: 1 }],
  );
  assert.equal(debt, 650000);
});

test('initials use the first two name parts', () => {
  assert.equal(patientInitials('Zokirjon Abdulaziz'), 'ZA');
  assert.equal(patientInitials('Odilov Murod'), 'OM');
});

test('service count splits stored category lists', () => {
  assert.equal(paymentServiceCount({ category: 'Davolash' }), 1); // i18n-allow: stored category fixture
  assert.equal(paymentServiceCount({ category: 'Karies davolash, Plomba' }), 2); // i18n-allow: stored category fixture
});
