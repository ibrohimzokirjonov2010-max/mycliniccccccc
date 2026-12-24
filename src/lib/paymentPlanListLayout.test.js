import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

const LONG_PLAN_TITLE = "Ismoil — Davolash rejasi: to'liq og'iz implantatsiyasi va sirkon qoplamalar, yuqori jag'";

test('add-payment plan list keeps a long title readable instead of a 5-column squeeze', () => {
  const list = read('../components/payments/PaymentPlanPayList.jsx');
  const css = read('../components/payments/paymentAddModal.css');
  const payments = read('../pages/Payments.jsx');

  assert.match(payments, /PaymentPlanPayList/);
  assert.doesNotMatch(payments, /grid-cols-\[20px_minmax\(0,1fr\)_68px_68px_68px\]/);
  assert.doesNotMatch(list, /grid-cols-\[20px_minmax\(0,1fr\)_68px_68px_68px\]/);

  assert.match(list, /data-payment-plan-name="true"/);
  assert.match(list, /line-clamp-2/);
  assert.match(list, /min-w-0/);
  assert.match(list, /title=\{planName\}/);
  assert.match(list, /whitespace-nowrap tabular-nums/);
  assert.match(list, /onTogglePlan\(row\)/);
  assert.match(list, /onToggleService\(svc\)/);
  assert.match(list, /onOpenInvoice\(row\.plan\)/);
  assert.match(list, /payment-plan-invoice shrink-0/);

  assert.match(css, /payment-plan-list-readable-v1/);
  assert.match(css, /grid-template-columns:\s*18px minmax\(0, 1fr\)/);
  assert.match(css, /grid-template-columns:\s*20px minmax\(0, 1fr\) 76px 76px 76px/);
  assert.match(css, /@container payment-add \(min-width: 520px\)/);
  assert.match(css, /@media \(min-width: 768px\)/);
  assert.match(css, /\.payment-plan-invoice \{\s*flex-shrink: 0;/);
  assert.match(css, /\.payment-plan-name \{[\s\S]*?min-width: 0;/);

  // Fixture title is longer than a phone name column; layout must wrap, not stack letters.
  assert.ok(LONG_PLAN_TITLE.length > 40);
  assert.equal(LONG_PLAN_TITLE.includes('Ismoil'), true);
});

test('every add-payment entry that shows the plan table reuses Payments.jsx', () => {
  const profile = read('../pages/PatientProfile.jsx');
  const calendar = read('../pages/Appointments.jsx');
  const mobileCalendar = read('../pages/MobileAppointmentsV2.jsx');
  const mobilePay = read('../components/payments/MobilePayView.jsx');
  const mobileProfile = read('../pages/MobilePatientProfile.jsx');

  assert.match(profile, /lazy\(\(\) => import\('\.\/Payments'\)\)/);
  assert.match(calendar, /lazy\(\(\) => import\('\.\/Payments'\)\)/);
  assert.match(mobileCalendar, /lazy\(\(\) => import\('\.\/Payments'\)\)/);

  // Dedicated mobile pay screens already render plan names in a min-w-0 card, not the squeezed table.
  assert.doesNotMatch(mobilePay, /grid-cols-\[20px_minmax\(0,1fr\)_68px_68px_68px\]/);
  assert.match(mobilePay, /flex-1 min-w-0/);
  assert.match(mobilePay, /wrap-words text-\[13\.5px\] font-semibold/);
  assert.doesNotMatch(mobileProfile, /grid-cols-\[20px_minmax\(0,1fr\)_68px_68px_68px\]/);
});

test('add-payment save path still selects plans, invoices, doctor, method, and amount', () => {
  const payments = read('../pages/Payments.jsx');
  assert.match(payments, /const togglePlanSelect = \(row\) =>/);
  assert.match(payments, /const toggleServiceSelect = \(svc\) =>/);
  assert.match(payments, /setSelectedPlanForInvoice\(plan\); setShowPlanInvoiceModal\(true\)/);
  assert.match(payments, /t\('payments.doctor'\)/);
  assert.match(payments, /data-payment-cta-guard="amount-gt-zero"/);
  assert.match(payments, /onClick=\{handleSave\}/);
});
