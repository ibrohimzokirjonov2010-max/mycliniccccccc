import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appointmentBucket,
  bookedAdSpend,
  commissionRateOf,
  commissionRateLabel,
  commissionShare,
  earnsCommission,
  paymentCommissionLabel,
  estimatedLeadAdSpend,
  formatRevenueAxis,
  isRemovedPatient,
  paymentDayKey,
  paymentMonthKey,
  revenueAxisDomain,
  serviceCategoryList,
  subscriptionRemainingDays,
  sumCommission,
  sumIncomeInMonth,
  summarizeAppointments,
  summarizeClinicDebt,
  unifiedAdSpend,
} from './clinicFinance.js';

test('patients and debts share one outstanding balance', () => {
  const patients = [
    { id: 'a', full_name: 'Ali', total_debt: 1000, total_paid: 0, status: 'Active' },
    { id: 'b', full_name: 'Vali', total_debt: -500000, total_paid: 500000, status: 'Active' },
    { id: 'c', full_name: 'Archived', total_debt: 9000000, status: 'archived' },
    { id: 'd', full_name: 'Plan only', total_debt: 0, status: 'Active' },
  ];
  const payments = [
    { id: 'p1', patient_id: 'a', type: 'Income', amount: 400, date: '2026-12-01' },
  ];
  const plans = [
    { patient_id: 'a', total_price: 1000, status: 'In Progress' },
    { patient_id: 'd', total_price: 2500, status: 'Completed' },
    { patient_id: 'b', total_price: 0, status: 'Cancelled' },
  ];

  const summary = summarizeClinicDebt(patients, payments, plans);
  assert.equal(isRemovedPatient(patients[2]), true);
  assert.equal(summary.debtorCount, 2);
  assert.equal(summary.totalDebt, 600 + 2500);
  assert.deepEqual(summary.rows.map((row) => row.id), ['d', 'a']);
});

test('commission uses the payment rate, then the staff rate, and never invents 30%', () => {
  const doctors = [
    { id: 'doc', name: 'Dr Karim', role: 'doctor', commission_rate: 30 },
    { id: 'boss', name: 'Clinic Owner', role: 'admin', commission_rate: 20 },
    { id: 'desk', name: 'Reception', role: 'receptionist', commission_rate: 10 },
  ];
  assert.equal(earnsCommission(doctors[0]), true);
  assert.equal(earnsCommission(doctors[1]), true);
  assert.equal(earnsCommission(doctors[2]), false);
  assert.equal(commissionRateOf({ commission_rate: 0 }, doctors[0]), 30);
  assert.equal(commissionRateOf({ commission_rate: 15 }, doctors[0]), 15);
  assert.equal(commissionRateOf({}, { commission_rate: 0 }), 0);

  const payments = [
    { type: 'Income', amount: 100000, doctor_id: 'doc' },
    { type: 'Income', amount: 50000, doctor_name: 'Clinic Owner' },
    { type: 'Income', amount: 80000, doctor_id: 'desk' },
    { type: 'Debt', amount: 999999, doctor_id: 'doc' },
  ];
  assert.equal(sumCommission(payments, doctors), Math.round(100000 * 0.3 + 50000 * 0.2));
});

test('an unset commission rate is labeled and the share stays 0', () => {
  const unset = commissionRateLabel({ commission_rate: null });
  assert.equal(unset.text, 'Foiz kiritilmagan');
  assert.equal(unset.unset, true);
  assert.equal(unset.rate, 0);
  assert.equal(commissionShare({ type: 'Income', amount: 100000 }, { commission_rate: null }), 0);
  assert.equal(paymentCommissionLabel({ type: 'Income', amount: 100000 }, { name: 'Dr' }).text, 'Foiz kiritilmagan');

  const zero = commissionRateLabel({ commission_rate: 0 });
  assert.equal(zero.text, '0%');
  assert.equal(zero.unset, false);
  assert.equal(zero.rate, 0);
  assert.equal(commissionShare({ type: 'Income', amount: 100000 }, { commission_rate: 0 }), 0);

  const quarter = commissionRateLabel({ commission_rate: 25 });
  assert.equal(quarter.text, '25%');
  assert.equal(quarter.rate, 25);
  assert.equal(commissionShare({ type: 'Income', amount: 100000 }, { commission_rate: 25 }), 25000);
  assert.equal(commissionRateOf({ type: 'Income', amount: 100000 }, { commission_rate: 25 }), 25);
});

test('current-month income follows Asia/Tashkent and does not require a YYYY-MM date prefix', () => {
  const payments = [
    { type: 'Income', amount: 100, date: '02.12.2026' },
    { type: 'Income', amount: 50, date: '2026-11-30' },
    { type: 'Income', amount: 25, created_at: '2026-12-02T20:30:00.000Z' },
    { type: 'Debt', amount: 999, date: '2026-12-02' },
    { type: 'Income', amount: 7, date: '2026-12-03T19:30:00.000Z' },
  ];
  assert.equal(paymentDayKey(payments[0]), '2026-12-02');
  assert.equal(paymentMonthKey(payments[2]), '2026-12');
  assert.equal(paymentDayKey(payments[4]), '2026-12-04');
  assert.equal(sumIncomeInMonth(payments, '2026-12'), 100 + 25 + 7);
});

test('a zero revenue series stays flat and the axis says mln, not a clipped ming', () => {
  assert.deepEqual(revenueAxisDomain([0, 0, 0]), [0, 1]);
  assert.deepEqual(revenueAxisDomain([0, 2_500_000]), [0, 2_500_000]);
  assert.equal(formatRevenueAxis(0, 2_500_000), '0 mln');
  assert.equal(formatRevenueAxis(500_000, 2_500_000), '0.5 mln');
  assert.equal(formatRevenueAxis(2_500_000, 2_500_000), '2.5 mln');
  assert.equal(formatRevenueAxis(250_000, 800_000), '250 ming');
});

test('dashboard appointment total includes every status reports already count', () => {
  const rows = [
    { status: 'Completed' },
    { status: 'Scheduled' },
    { status: 'Waiting' },
    { status: 'Kutilmoqda' },
    { status: '' },
  ];
  const summary = summarizeAppointments(rows);
  assert.equal(appointmentBucket('Waiting'), 'waiting');
  assert.equal(summary.total, 5);
  assert.equal(summary.buckets.waiting, 2);
  assert.equal(summary.buckets.scheduled, 2);
  assert.equal(summary.buckets.completed, 1);
});

test('marketing ad spend and reklama expenses are the same figure', () => {
  const leads = [
    { source: 'Facebook Ads' },
    { source: 'Facebook Ads' },
  ];
  const estimated = estimatedLeadAdSpend(leads);
  assert.equal(estimated, 2 * Math.round(25000 * 0.93));
  assert.equal(unifiedAdSpend({ leads, expenses: [] }), estimated);
  const expenses = [{ category: 'marketing', amount: 395150, description: 'Target' }];
  assert.equal(bookedAdSpend(expenses), 395150);
  assert.equal(unifiedAdSpend({ leads, expenses }), 395150);
  assert.equal(bookedAdSpend([{ category: 'utilities', description: 'Reklama Instagram', amount: 1000 }]), 1000);
});

test('service departments ignore blanks, duplicates, inactive rows, and empty defaults', () => {
  const defaults = ['Terapiya', 'Jarrohlik'];
  const list = serviceCategoryList({
    order: ['Terapiya', 'terapiya', '', 'Ortodontiya'],
    defaults,
    dbCategories: [
      { name: 'Jarrohlik', is_active: true },
      { name: 'Nofaol', is_active: false },
    ],
    services: [
      { category: 'Terapiya' },
      { category: 'Terapiya' },
      { category: 'Jarrohlik' },
    ],
  });
  assert.deepEqual(list, ['Terapiya', 'Ortodontiya', 'Jarrohlik']);
});

test('subscription days come from one expiry and ignore a second trial countdown', () => {
  const now = new Date(2026, 11, 3, 15, 0, 0);
  const clinic = { expires_at: '2029-12-31', trial_ends_at: '2026-12-09' };
  assert.equal(subscriptionRemainingDays(clinic, now), 1124);
  assert.equal(subscriptionRemainingDays({ trial_ends_at: '2026-12-09' }, now), 6);
  assert.equal(subscriptionRemainingDays({ expires_at: '2026-12-09T00:00:00.000Z' }, now), 6);
  assert.equal(subscriptionRemainingDays({}, now), null);
});
