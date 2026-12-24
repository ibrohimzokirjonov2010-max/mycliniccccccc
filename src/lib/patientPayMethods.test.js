import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  PATIENT_PAY_METHODS,
  PATIENT_PAY_METHOD_VALUES,
  formatPatientPayMethod,
  isSelectablePatientPayMethod,
} from './patientPayMethods.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('patient payment selector offers only Karta and Naqd pul', () => {
  assert.deepEqual(PATIENT_PAY_METHOD_VALUES, ['Card', 'Cash']);
  assert.deepEqual(PATIENT_PAY_METHODS.map((method) => method.label), ['Karta', 'Naqd pul']);
  assert.equal(isSelectablePatientPayMethod('Card'), true);
  assert.equal(isSelectablePatientPayMethod('Cash'), true);
  assert.equal(isSelectablePatientPayMethod('Click'), false);
  assert.equal(isSelectablePatientPayMethod('Payme'), false);
  assert.equal(isSelectablePatientPayMethod('Transfer'), false);
});

test('historical click, payme, and transfer payments still render labels', () => {
  assert.equal(formatPatientPayMethod('click'), 'Click');
  assert.equal(formatPatientPayMethod('Click'), 'Click');
  assert.equal(formatPatientPayMethod('payme'), 'Payme');
  assert.equal(formatPatientPayMethod('Payme'), 'Payme');
  assert.equal(formatPatientPayMethod('transfer'), "Bank o'tkazmasi");
  assert.equal(formatPatientPayMethod('Transfer'), "Bank o'tkazmasi");
  assert.equal(formatPatientPayMethod('card'), 'Karta');
  assert.equal(formatPatientPayMethod('Cash'), 'Naqd pul');
  assert.equal(formatPatientPayMethod(''), '—');
  assert.equal(formatPatientPayMethod(null), '—');
  assert.equal(formatPatientPayMethod('unknown-wallet'), 'unknown-wallet');
});

test('CRM patient payment selectors do not offer Click, Payme, or bank transfer', () => {
  const mobilePay = read('../components/payments/MobilePayView.jsx');
  const desktopPay = read('../pages/Payments.jsx');
  const visitFlow = read('../pages/MobileVisitFlow.jsx');
  const profile = read('../pages/PatientProfile.jsx');
  const nativePay = read('../../mobile/src/app/(app)/payment/new.tsx');

  assert.match(mobilePay, /PATIENT_PAY_METHODS/);
  assert.doesNotMatch(mobilePay, /value: 'Click'/);
  assert.doesNotMatch(mobilePay, /value: 'Payme'/);
  assert.doesNotMatch(mobilePay, /value: 'Transfer'/);

  const addSelect = desktopPay.slice(
    desktopPay.indexOf("value={form.method || 'Cash'}"),
    desktopPay.indexOf("value={form.method || 'Cash'}") + 900,
  );
  assert.match(addSelect, /SelectItem value="Cash"/);
  assert.match(addSelect, /SelectItem value="Card"/);
  assert.doesNotMatch(addSelect, /SelectItem value="Click"/);
  assert.doesNotMatch(addSelect, /SelectItem value="Payme"/);
  assert.doesNotMatch(addSelect, /SelectItem value="Transfer"/);

  const editSelect = desktopPay.slice(
    desktopPay.indexOf('data-testid="payment-edit-form"'),
    desktopPay.indexOf('data-testid="payment-edit-form"') + 1800,
  );
  assert.match(editSelect, /option value="Cash"/);
  assert.match(editSelect, /option value="Card"/);
  assert.doesNotMatch(editSelect, /<option value="Click">/);
  assert.doesNotMatch(editSelect, /<option value="Payme">/);
  assert.doesNotMatch(editSelect, /<option value="Transfer">/);

  assert.match(visitFlow, /id: 'Cash'/);
  assert.match(visitFlow, /id: 'Card'/);
  assert.doesNotMatch(visitFlow, /id: 'Click'/);
  assert.doesNotMatch(visitFlow, /id: 'Payme'/);

  const installment = profile.slice(
    profile.indexOf("value={installmentPaymentModal.method}"),
    profile.indexOf("value={installmentPaymentModal.method}") + 700,
  );
  assert.match(installment, /SelectItem value="Cash"/);
  assert.match(installment, /SelectItem value="Card"/);
  assert.doesNotMatch(installment, /SelectItem value="Transfer"/);

  assert.match(nativePay, /id: 'Cash'/);
  assert.match(nativePay, /id: 'Card'/);
  assert.doesNotMatch(nativePay, /id: 'Transfer'/);
});

test('subscription Click and Payme billing stays in place', () => {
  const payme = read('../../api/payme.js');
  const clickPrepare = read('../../api/click/prepare.js');
  const clickComplete = read('../../api/click/complete.js');
  const cardStatus = read('../../api/card/status.js');
  assert.match(payme, /Payme Merchant API/);
  assert.match(clickPrepare, /Click SHOP API Prepare/);
  assert.match(clickComplete, /Click SHOP API Complete/);
  assert.match(cardStatus, /Click ulanganmi/);
});
