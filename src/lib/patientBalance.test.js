import assert from 'node:assert/strict';
import test from 'node:test';
import { ledgerForPatient, storedPatientBalance } from './paymentDebt.js';

test('a planned implant plan is debt, and its Debt row is not added again', () => {
  const patientId = 'patient-akxmeoac6';
  const plans = [
    {
      id: 'plan-imp',
      patient_id: patientId,
      status: 'Planned',
      total_price: 1250000,
      notes: '[implant:imp-1]',
      services: [{
        implant_id: 'imp-1',
        service_name: 'Implant',
        tooth_number: '16',
        price: 1250000,
        status: 'planned',
      }],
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
  const debtSum = payments.reduce((sum, row) => sum + row.amount, 0);
  assert.equal(debtSum, 1270000);
  const ledger = ledgerForPatient(payments, plans, patientId);
  assert.equal(ledger.debt, 1270000);
  assert.equal(ledger.paid, 0);
  assert.deepEqual(storedPatientBalance(payments, plans, patientId), {
    total_paid: 0,
    total_debt: 1270000,
  });
});
