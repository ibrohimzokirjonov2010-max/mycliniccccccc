import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { paymentWriteHasAppointmentId, sanitizePaymentWrite } from './paymentWrite.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('payments write payload strips appointment_id and other missing columns', () => {
  const cleaned = sanitizePaymentWrite({
    patient_id: 'p1',
    patient_name: 'Ali',
    type: 'Debt',
    amount: 150000,
    method: '—',
    date: '2026-12-24',
    appointment_id: 'appt-99',
    treatment_id: 'tr-1',
    notes: 'Avtomatik: Plomba',
  });
  assert.equal(paymentWriteHasAppointmentId(cleaned), false);
  assert.equal(cleaned.appointment_id, undefined);
  assert.equal(cleaned.treatment_id, undefined);
  assert.equal(cleaned.patient_id, 'p1');
  assert.equal(cleaned.amount, 150000);
  assert.equal(cleaned.notes, 'Avtomatik: Plomba');
});

test('Payment.create and Payment.update never send appointment_id to /rest/v1/payments', () => {
  const client = read('../api/base44Client.jsx');
  assert.match(client, /sanitizePaymentWrite/);
  assert.match(client, /if \(this\.entityName === 'Payment'\) incoming = sanitizePaymentWrite\(incoming\)/);
  assert.match(client, /if \(this\.entityName === 'Payment'\) record = sanitizePaymentWrite\(record\)/);
  assert.match(client, /if \(this\.entityName === 'Payment'\) recordToUpdate = sanitizePaymentWrite\(recordToUpdate\)/);

  const modal = read('../components/appointments/AppointmentModal.jsx');
  const debtFn = modal.slice(modal.indexOf('const createDebtRecord'), modal.indexOf('const handleSave'));
  assert.doesNotMatch(debtFn, /appointment_id/);
  assert.match(modal, /form\.status === 'Completed'/);
  assert.match(modal, /onSaved\(\);\s*onClose\(\);/);
  assert.match(modal, /saveLockRef/);
});
