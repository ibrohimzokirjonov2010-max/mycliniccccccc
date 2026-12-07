import assert from 'node:assert/strict';
import test from 'node:test';
import { paymentBusinessValue, paymentStamp } from './clinicTime.js';
import { paymentDayKey, paymentMatchesSearch, reconcileClinicIncome } from './clinicFinance.js';
import { computePatientBalances } from './paymentDebt.js';
import { canonicalPhone, findNameDuplicates, findPhoneDuplicates, phoneKey } from './phoneNumber.js';
import { staffFieldErrors, branchPhoneError } from './staffValidation.js';
import { toothServiceMismatch } from './toothServiceMatch.js';

test('payment screens use the business date, not the import clock', () => {
  const row = { date: '2026-08-22', created_at: '2026-12-02T18:54:00.000Z', amount: 1000, type: 'Income' };
  assert.equal(paymentBusinessValue(row), '2026-08-22');
  assert.equal(paymentStamp(row).date, '22.08.2026');
  assert.equal(paymentDayKey(row), '2026-08-22');
  assert.equal(paymentMatchesSearch({ patient_name: 'Ali', amount: 15000 }, 'ali'), true);
  assert.equal(paymentMatchesSearch({ patient_name: 'Ali' }, 'vali'), false);
});

test('a partial payment on the receipt includes itself in the remaining debt', () => {
  const plans = [{ id: 'p1', patient_id: 'pat', total_price: 80000, status: 'In Progress' }];
  const older = { id: 'old', patient_id: 'pat', type: 'Income', amount: 0, created_at: '2026-12-01T00:00:00Z' };
  const fresh = { id: 'new', patient_id: 'pat', type: 'Income', amount: 30000, created_at: '2026-12-05T00:00:00Z' };
  const without = computePatientBalances([older], plans);
  const withPay = computePatientBalances([older, fresh], plans);
  assert.equal(without.balances.new, undefined);
  assert.equal(withPay.balances.new.debtAtTime, 50000);
  assert.equal(withPay.totals.pat.currentDebt, 50000);
});

test('prepayment above the plan becomes credit instead of a blocked zero', () => {
  const plans = [{ id: 'p1', patient_id: 'pat', total_price: 0, status: 'Completed' }];
  const pay = { id: 'pre', patient_id: 'pat', type: 'Income', amount: 40000, created_at: '2026-12-05T00:00:00Z' };
  const { totals, balances } = computePatientBalances([pay], plans);
  assert.equal(totals.pat.currentDebt, 0);
  assert.equal(totals.pat.credit, 40000);
  assert.equal(balances.pre.creditAtTime, 40000);
});

test('payroll names the unassigned gap separately from doctors on the list', () => {
  const doctors = [{ id: 'd1', name: 'Karimov' }];
  const everyone = [...doctors, { id: 'r1', name: 'Reception', role: 'receptionist' }];
  const payments = [
    { type: 'Income', amount: 100, doctor_id: 'd1' },
    { type: 'Income', amount: 40 },
    { type: 'Income', amount: 15, doctor_id: 'r1', doctor_name: 'Reception' },
  ];
  const split = reconcileClinicIncome(payments, doctors, everyone);
  assert.equal(split.clinic, 155);
  assert.equal(split.assigned, 100);
  assert.equal(split.unassigned, 40);
  assert.equal(split.outside, 15);
});

test('phones normalize and duplicates warn without merging', () => {
  assert.equal(phoneKey('99834534534'), '99834534534');
  assert.equal(canonicalPhone('998901234567'), '+998 90 123 45 67');
  assert.equal(canonicalPhone('94 347-47-37'), '+998 94 347 47 37');
  assert.equal(canonicalPhone('943474737'), canonicalPhone('+998 94 347 47 37'));
  const rows = [
    { id: 'a', full_name: 'Ibragimov Shavkat', phone: '998901112233' },
    { id: 'b', full_name: 'Ibragimov Shavkat', phone: '+998 90 111 22 33' },
  ];
  assert.equal(findPhoneDuplicates(rows, '998901112233').length, 2);
  assert.equal(findNameDuplicates(rows, 'ibragimov shavkat').length, 2);
  assert.equal(findPhoneDuplicates(rows, '998901112233', 'a').length, 1);
});

test('staff and branch forms reject a letter phone, a short password, and a 150% share', () => {
  const errors = staffFieldErrors({ full_name: '', username: '', password: 'ab', phone: 'abc', commission: 150 });
  assert.ok(errors.full_name);
  assert.ok(errors.password);
  assert.ok(errors.phone);
  assert.ok(errors.commission);
  assert.equal(branchPhoneError('abc'), errors.phone ? branchPhoneError('abc') : '');
  assert.ok(branchPhoneError('abc'));
  assert.equal(branchPhoneError('+998901112233'), '');
});

test('a primary-tooth service on permanent tooth 16 is a warning, not a silent save', () => {
  assert.match(toothServiceMismatch('Sut tishini olish', 16), /doimiy/);
  assert.equal(toothServiceMismatch('Sut tishini olish', 55), '');
  assert.equal(toothServiceMismatch('Plomba', 16), '');
});
