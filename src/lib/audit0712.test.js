import assert from 'node:assert/strict';
import test from 'node:test';
import { debtForPatient, isUnallocatedDeposit, ledgerForPatient } from './paymentDebt.js';
import {
  calendarWeekKeys,
  formatClinicDateTime,
  formatClinicTime,
  parseClinicValue,
  toClinicUtcIso,
} from './clinicTime.js';
import { clampMoney, formatClinicMoney, MONEY_ABS_MAX } from './currencyLabel.js';
import { doctorPatientIds, isPaidSalaryExpense, reconcileClinicIncome, weeklyRevenueSeries } from './clinicFinance.js';

test('accepted plan totals minus allocated payments, deposits excluded', () => {
  const plans = [
    { id: 'p1', patient_id: 'pat', total_price: 70000, status: 'In Progress' },
    { id: 'p2', patient_id: 'pat', total_price: 150000, status: 'Accepted' },
  ];
  const pays = [
    { id: 'in', patient_id: 'pat', type: 'Income', amount: 150000, date: '2026-12-01T08:00:00Z' },
    { id: 'book', patient_id: 'pat', type: 'Debt', amount: 30000, date: '2026-12-02T08:00:00Z' },
  ];
  assert.equal(debtForPatient(pays, plans, 'pat'), 70000);
  const ledger = ledgerForPatient(pays, plans, 'pat');
  assert.equal(ledger.paid, 150000);
  assert.equal(ledger.deposit, 0);
});

test('an advance stays a deposit until it is explicitly allocated', () => {
  const plans = [{ id: 'p1', patient_id: 'pat', total_price: 40000, status: 'In Progress' }];
  const advance = {
    id: 'adv',
    patient_id: 'pat',
    type: 'Income',
    amount: 10000,
    category: "Oldindan to'lov",
    notes: 'Bemor avans depoziti',
    date: '2026-12-07T13:13:00.000Z',
  };
  assert.equal(isUnallocatedDeposit(advance), true);
  const before = ledgerForPatient([advance], plans, 'pat');
  assert.equal(before.debt, 40000);
  assert.equal(before.deposit, 10000);
  assert.equal(before.paid, 0);
  const allocated = { ...advance, notes: `${advance.notes}\n[ALLOCATED]` };
  const after = ledgerForPatient([allocated], plans, 'pat');
  assert.equal(after.debt, 30000);
  assert.equal(after.deposit, 0);
  assert.equal(after.paid, 10000);
});

test('clinic clocks display as DD.MM.YYYY HH:mm in Asia/Tashkent without a second +5h', () => {
  assert.equal(formatClinicDateTime('2026-12-07T13:13:00.000Z'), '07.12.2026 18:13');
  assert.equal(formatClinicDateTime('2026-12-07T18:13'), '07.12.2026 18:13');
  assert.equal(formatClinicTime('2026-12-05T00:00:00.000Z'), '');
  assert.equal(parseClinicValue('2026-12-05T00:00:00.000Z').dateOnly, '2026-12-05');
  assert.equal(formatClinicDateTime('2026-12-05 05:00'), '05.12.2026 05:00');
  const stored = toClinicUtcIso('2026-12-07T18:13');
  assert.equal(stored, '2026-12-07T13:13:00.000Z');
  assert.equal(formatClinicDateTime(stored), '07.12.2026 18:13');
});

test('money uses spaces and rejects a 99-trillion input', () => {
  assert.equal(formatClinicMoney(176896980), "176 896 980 so'm");
  assert.equal(formatClinicMoney(1600000), "1 600 000 so'm");
  assert.equal(clampMoney('99,999,999,999,999'), MONEY_ABS_MAX);
  assert.equal(clampMoney('150000'), 150000);
});

test('weekly revenue is the Monday–Sunday range in Asia/Tashkent', () => {
  const now = new Date('2026-12-07T08:00:00Z');
  const week = calendarWeekKeys(now);
  assert.equal(week.start, '2026-12-07');
  assert.equal(week.end, '2026-12-13');
  assert.equal(week.days.length, 7);
  assert.equal(week.days[0], '2026-12-07');
  assert.equal(week.days[6], '2026-12-13');
  const series = weeklyRevenueSeries([
    { type: 'Income', amount: 110000, date: '2026-12-07' },
    { type: 'Income', amount: 50000, date: '2026-12-01' },
  ], now);
  assert.equal(series.total, 110000);
  assert.equal(series.days[0].revenue, 110000);
  assert.equal(series.days[1].revenue, 0);
});

test('payroll unassigned matches an explicit doctor, and unpaid share is not an expense', () => {
  const doctors = [{ id: 'zafar', name: 'Dr. Zafar' }];
  const payments = [
    { type: 'Income', amount: 17433000 },
    { type: 'Income', amount: 1000, doctor_id: 'zafar', patient_id: 'a' },
  ];
  const split = reconcileClinicIncome(payments, doctors, doctors);
  assert.equal(split.unassigned, 17433000);
  assert.equal(split.assigned, 1000);
  const ids = doctorPatientIds(doctors[0], {
    payments,
    appointments: [{ doctor_id: 'zafar', patient_id: 'b' }, { doctor_id: 'zafar', patient_id: 'a' }],
    staff: doctors,
  });
  assert.equal(ids.size, 2);
  assert.equal(isPaidSalaryExpense({ synthetic: true, category: 'salary', amount: 70256574 }), false);
  assert.equal(isPaidSalaryExpense({ category: 'salary', amount: 1000, notes: 'payroll-payout:zafar:2026-12' }), true);
});
