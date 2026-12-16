import fs from 'node:fs';
import { resolveClinicPlan } from '../src/lib/planAccess.js';
import {
  PLAN_CATALOG,
  LEGACY_FEES,
  LANDING_TARIFFS,
  MRR_EXCLUDED_CLINIC_IDS,
  ZERO_FEE_POLICY,
  catalogAmount,
  isCustomMonthly,
  displayMonthlyFee,
  feeBadge,
  resolveLifecycle,
  extendExpiry,
  buildPaymentEntry,
  mergeLedgers,
  normalizeClinicBilling,
  stripAdminFields,
  summarizeMrr,
  countsTowardMrr,
  latestPaidDate,
  stripBackupValue,
} from '../src/utils/superAdminBilling.js';

let failed = 0;
function assert(cond, msg) {
  if (!cond) {
    failed += 1;
    console.error('FAIL', msg);
  }
}

const now = new Date(2026, 8, 22, 12, 0, 0);

const trial = resolveLifecycle({
  status: 'Active',
  subscription_status: 'trialing',
  trial_ends_at: '2026-10-06',
  expires_at: '2026-10-06',
}, now);
assert(trial.key === 'trialing' && trial.badge === 'trial', `trial key ${trial.key}`);

const expiringTrial = resolveLifecycle({
  status: 'Active',
  subscription_status: 'trialing',
  trial_ends_at: '2026-09-28',
  expires_at: '2026-09-28',
}, now);
assert(expiringTrial.key === 'expiring' && expiringTrial.trial, `expiring trial ${expiringTrial.key}`);

const active = resolveLifecycle({
  status: 'Active',
  subscription_status: 'active',
  expires_at: '2026-12-31',
  last_payment_date: '2026-09-01',
}, now);
assert(active.key === 'active', `active ${active.key}`);

const forcedActive = resolveLifecycle({
  status: 'Active',
  subscription_status: 'active',
  expires_at: '2026-12-31',
  last_payment_date: '2025-10-01',
}, now);
assert(forcedActive.key === 'active', `explicit active overrides stale ${forcedActive.key}`);

const pastDue = resolveLifecycle({
  status: 'Active',
  expires_at: '2026-12-31',
  last_payment_date: '2025-10-01',
}, now);
// expires_at kelajakda -> to'langan (Ibrohim Dent holati), Qarzdor EMAS
assert(pastDue.key === 'active', `future expiry must be active, got ${pastDue.key}`);
const pastDueToday = resolveLifecycle({ status: 'Active', subscription_status: 'past_due', expires_at: now.toISOString().slice(0, 10) }, now);
assert(pastDueToday.key === 'past_due', `past due today ${pastDueToday.key}`);

const expired = resolveLifecycle({
  status: 'Active',
  expires_at: '2026-01-01',
  last_payment_date: '2025-12-01',
}, now);
assert(expired.key === 'expired', `expired ${expired.key}`);

const legacy = resolveLifecycle({ status: 'Active', plan: 'pro' }, now);
assert(legacy.key === 'active', `legacy unlimited ${legacy.key}`);

assert(catalogAmount('basic') === 99000, 'basic price');
assert(catalogAmount('pro') === 189000, 'pro price');
assert(catalogAmount('premium') === 349000, 'premium price');
assert(PLAN_CATALOG.basic.landing.includes('Basic'), 'basic map');
assert(PLAN_CATALOG.premium.landing.includes('Premium'), 'premium map');
assert(isCustomMonthly({ plan: 'pro', monthly_fee: 250000 }) === true, 'custom fee');
assert(isCustomMonthly({ plan: 'basic', monthly_fee: 0 }) === false, 'zero fee is not a custom price');
assert(ZERO_FEE_POLICY === 'zero', 'fee 0 policy stays zero');
assert(displayMonthlyFee({ plan: 'premium', tariff: 'premium', monthly_fee: 0 }) === 0, 'fee 0 displays as 0');
assert(feeBadge({ id: 'default_clinic', monthly_fee: 0 }) === 'Bepul/Ichki', 'ibrohim badge');
assert(displayMonthlyFee({ plan: 'pro', monthly_fee: 500000 }) === 500000, 'ava fee stays 500000');
assert(isCustomMonthly({ plan: 'basic', monthly_fee: 99000 }) === false, 'catalog basic');
assert(isCustomMonthly({ plan: 'pro', monthly_fee: 1990000 }) === false, 'historical pro is known');
assert(isCustomMonthly({ plan: 'pro', monthly_fee: 3490000 }) === false, 'historical klinika is known');
assert(isCustomMonthly({ plan: 'basic', monthly_fee: 990000 }) === false, 'historical start is known');
assert(isCustomMonthly({ plan: 'premium', monthly_fee: 349000 }) === false, 'catalog premium');

const tariffFile = JSON.parse(fs.readFileSync(new URL('../landing/config/shifo-tariffs.json', import.meta.url), 'utf8'));
assert(tariffFile.legacyPortalMonthlyFee.basic === LEGACY_FEES.basic, 'legacy basic matches landing config');
assert(tariffFile.legacyPortalMonthlyFee.pro === LEGACY_FEES.pro, 'legacy pro matches landing config');
assert(tariffFile.legacyPortalMonthlyFee.premium === LEGACY_FEES.premium, 'legacy premium matches landing config');
tariffFile.tariffs.forEach((plan) => {
  const known = LANDING_TARIFFS.find((row) => row.id === plan.id);
  assert(known && known.priceUzs === plan.priceUzs && known.crmPlan === plan.crmPlan, `tariff drift ${plan.id}`);
});

assert(extendExpiry('2026-12-31', 30, now) === '2027-01-30', `extend future ${extendExpiry('2026-12-31', 30, now)}`);
assert(extendExpiry('2020-01-01', 30, now) === '2026-10-22', `extend past ${extendExpiry('2020-01-01', 30, now)}`);

const entry = buildPaymentEntry({
  clinic: { id: 'ava-dent', name: 'Ava', payme_merchant_id: 'm1' },
  amount: 189000,
  method: 'payme',
  periodDays: 30,
  now,
});
assert(entry.method === 'payme' && entry.webhook_status === 'received' && entry.period_days === 30, 'payme entry');
assert(entry.date === '2026-09-22' && entry.paidAt === '2026-09-22' && entry.amountUzs === 189000, `entry shape ${entry.date}`);

const bare = buildPaymentEntry({
  clinic: { id: 'x', name: 'X' },
  amount: 1000,
  method: 'click',
  periodDays: 30,
  now,
});
assert(bare.webhook_status === 'not_configured', `click webhook ${bare.webhook_status}`);

const manual = buildPaymentEntry({
  clinic: { id: 'x', name: 'X' },
  amount: 0,
  method: 'manual',
  periodDays: 30,
  now,
});
assert(manual.webhook_status === 'not_required', 'manual webhook');

const merged = mergeLedgers(
  [{ id: 'a', name: 'A', payment_ledger: [{ id: 'p1', date: '2026-09-01', amount: 1 }] }],
  [
    { id: 'p1', date: '2026-09-01', amount: 9, clinic_id: 'a' },
    { id: 'p2', created_at: '2026-09-02T00:00:00.000Z', amount: 2, clinic_id: 'a', clinic_name: 'A' },
  ],
);
assert(merged.length === 2 && merged[0].id === 'p2', `merge ${merged.map((row) => row.id).join(',')}`);

const landingRow = mergeLedgers([{
  id: 'c0123abcd',
  name: 'Smile',
  payment_ledger: [{
    id: 'pay-ORDER',
    amountUzs: 1990000,
    method: 'payme',
    paidAt: '2026-09-22',
    subscriptionStatus: 'active',
    orderId: 'ORDER',
    note: 'Pro to\'lovi',
  }, {
    id: 'trial-lead',
    amountUzs: 0,
    method: 'trial',
    paidAt: '2026-09-01',
    subscriptionStatus: 'trialing',
    orderId: null,
    note: 'Bepul sinov',
  }],
}], []);
const paidLanding = landingRow.find((row) => row.id === 'pay-ORDER');
const trialLanding = landingRow.find((row) => row.id === 'trial-lead');
assert(paidLanding.amount === 1990000 && paidLanding.date === '2026-09-22' && paidLanding.status === 'paid' && paidLanding.webhook_status === 'received', 'landing payme row');
assert(trialLanding.status === 'trial' && trialLanding.method === 'trial' && trialLanding.webhook_status === 'not_required', 'landing trial row');

const trialForm = normalizeClinicBilling({
  id: 'star',
  name: 'Star',
  password: 'secret',
  plan: 'basic',
  monthly_fee: '150000',
  subscription_status: 'trialing',
  status: 'Active',
  admin_password: 'should-not-stick',
}, now);
assert(trialForm.trial_ends_at === '2026-10-06', `trial end ${trialForm.trial_ends_at}`);
assert(trialForm.expires_at === '2026-10-06', `trial expiry ${trialForm.expires_at}`);
assert(trialForm.monthly_fee === 150000, 'custom fee kept');
assert(trialForm.plan === 'basic', 'plan kept');
const stripped = stripAdminFields(trialForm);
assert(!('admin_password' in stripped), 'admin password stripped');
assert(stripped.password === 'secret', 'clinic password kept for login handoff');

const expiredForm = normalizeClinicBilling({
  subscription_status: 'expired',
  expires_at: '2026-12-31',
  plan: 'pro',
  monthly_fee: 189000,
}, now);
assert(expiredForm.expires_at === '2026-09-21', `forced expiry ${expiredForm.expires_at}`);

const mrrNow = new Date(2026, 11, 14, 12, 0, 0);
const activeShape = {
  status: 'Active',
  subscription_status: 'active',
  expires_at: '2027-12-31',
  last_payment_date: '2026-12-01',
};
const mrrClinics = [
  { id: 'ava-dent', name: 'Ava Dent', plan: 'pro', tariff: 'pro', monthly_fee: 500000, ...activeShape },
  { id: 'default_clinic', name: 'Ibrohim Dent', plan: 'pro', tariff: 'premium', monthly_fee: 0, ...activeShape },
  { id: 'demo_clinic', name: 'Demo', plan: 'pro', monthly_fee: 189000, ...activeShape },
  { id: 'qa_review_0212', name: 'QA review', plan: 'basic', monthly_fee: 99000, ...activeShape },
  { id: 'qa_test_1811', name: 'QA test', plan: 'premium', tariff: 'premium', monthly_fee: 349000, ...activeShape },
  {
    id: 'evrodent-demo',
    name: 'EvroDent Demo',
    plan: 'pro',
    monthly_fee: 189000,
    status: 'Active',
    subscription_status: 'trialing',
    trial_ends_at: '2026-12-18',
    expires_at: '2026-12-18',
  },
  {
    id: 'year-clinic',
    name: 'Yillik',
    plan: 'basic',
    monthly_fee: 1200000,
    billing_cycle: 'year',
    ...activeShape,
  },
];
const mrr = summarizeMrr(mrrClinics, mrrNow);
assert(MRR_EXCLUDED_CLINIC_IDS.join(',') === 'demo_clinic,qa_review_0212,qa_test_1811', 'exclusion list');
assert(mrr.total === 500000 + 100000, `mrr total ${mrr.total}`);
assert(mrr.byPlan.pro === 500000, `pro card ${mrr.byPlan.pro}`);
assert(mrr.byPlan.premium === 0, `premium card ${mrr.byPlan.premium}`);
assert(mrr.byPlan.basic === 100000, `yearly basic ${mrr.byPlan.basic}`);
assert(countsTowardMrr(mrrClinics.find((row) => row.id === 'default_clinic'), mrrNow) === true, 'ibrohim stays in the sum as 0');
assert(countsTowardMrr(mrrClinics.find((row) => row.id === 'evrodent-demo'), mrrNow) === false, 'expiring trial stays out');
assert(resolveClinicPlan(mrrClinics[1]) === 'premium', 'ibrohim plan');
assert(latestPaidDate(
  { id: 'ava-dent', last_payment_date: '2026-01-01' },
  [{ clinic_id: 'ava-dent', status: 'paid', paid_at: '2026-12-01T08:00:00.000Z', amount: 500000 }],
) === '2026-12-01', 'oxirgi tolov follows the paid row');
assert(latestPaidDate({ id: 'ava-dent', last_payment_date: '2026-11-02' }, []) === '2026-11-02', 'oxirgi tolov falls back to the column');
const backupStripped = stripBackupValue({
  id: 'ava-dent',
  name: 'Ava Dent',
  owner_email: 'a@b.c',
  owner_phone: '+998',
  password: 'secret',
  users: [{ name: 'Ali', phone: '90', salary: 1, commission_rate: 10, password: 'x' }],
});
assert(backupStripped.name === 'Ava Dent' && !backupStripped.owner_email && !backupStripped.owner_phone && !backupStripped.password, 'clinic pii stripped');
assert(!backupStripped.users[0].phone && !backupStripped.users[0].salary && backupStripped.users[0].name === 'Ali', 'staff pii stripped');

const realSet = summarizeMrr([
  { id: 'ava-dent', name: 'Ava Dent', plan: 'pro', monthly_fee: 500000, ...activeShape },
  { id: 'default_clinic', name: 'Ibrohim Dent', plan: 'premium', tariff: 'premium', monthly_fee: 0, ...activeShape },
  { id: 'demo_clinic', monthly_fee: 189000, plan: 'pro', ...activeShape },
  { id: 'qa_review_0212', monthly_fee: 99000, plan: 'basic', ...activeShape },
  { id: 'qa_test_1811', monthly_fee: 349000, plan: 'premium', tariff: 'premium', ...activeShape },
  {
    id: 'evrodent-demo',
    monthly_fee: 189000,
    plan: 'pro',
    status: 'Active',
    subscription_status: 'trialing',
    trial_ends_at: '2027-01-20',
    expires_at: '2027-01-20',
  },
], mrrNow);
assert(realSet.total === 500000 && realSet.byPlan.pro === 500000 && realSet.byPlan.premium === 0 && realSet.byPlan.basic === 0, `expected ava-only mrr ${realSet.total}`);

const churnPending = {
  id: 'churn-pending',
  name: 'Churn',
  plan: 'pro',
  monthly_fee: 189000,
  status: 'Active',
  subscription_status: 'canceled',
  canceled_at: '2026-12-10T03:00:00.000Z',
  cancel_at_period_end: true,
  expires_at: '2027-06-01',
  last_payment_date: '2026-12-01',
};
const churnLife = resolveLifecycle(churnPending, mrrNow);
assert(churnLife.key === 'canceled' && churnLife.label === 'Bekor qilingan', `canceled lifecycle ${churnLife.key}`);
assert(countsTowardMrr(churnPending, mrrNow) === false, 'canceled leaves MRR immediately');
const withChurn = summarizeMrr([...mrrClinics, churnPending], mrrNow);
assert(withChurn.total === mrr.total, `canceled must not change MRR ${withChurn.total}`);
const endedCancel = resolveLifecycle({
  status: 'Active',
  subscription_status: 'cancelled',
  canceled_at: '2026-01-02T00:00:00.000Z',
  expires_at: '2026-02-01',
}, mrrNow);
assert(endedCancel.key === 'expired' && endedCancel.canceled === true, 'ended cancel expires normally');

if (failed) {
  console.error(`${failed} assertion(s) failed`);
  process.exit(1);
}
console.log('superadmin billing assertions passed');
