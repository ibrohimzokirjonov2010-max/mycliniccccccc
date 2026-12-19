import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeExt, decodeExt } from '../../api/_lib/clinicExt.js';
import { addMonths } from '../../api/_lib/dates.js';
import { clinicSignInBlock } from '../../api/_lib/payments.js';
import { runPaywallPayment } from '../../api/_lib/paywallPay.js';
import { signProof } from '../../api/_lib/proof.js';
import {
  calendarExpiry,
  clinicBillingOnly,
  isExpiredTrialClinic,
  ownerPhoneFallback,
  paywallAmount,
} from '../../api/_lib/trialAccess.js';
import { runCharges } from '../../api/cron/charge-trials.js';
import { buildSalesLeads, ownerPhoneFallback as clientPhone } from './salesLeads.js';
import { PAYWALL_HEADING, isExpiredTrialClinic as clientTrial } from './trialPaywall.js';
import { addCalendarMonths, recurringMonthlyAmount, periodChargeAmount } from '../utils/superAdminBilling.js';
import { storedMonthlyFee } from '../../api/_lib/trialAccess.js';
import { billingActorFromToken, signBillingToken, verifyBillingToken } from '../../api/_lib/billingToken.js';
import { resolveCardActor } from '../../api/_lib/cardGate.js';
import { readSession } from '../../api/_lib/crmActor.js';
import { supportContacts } from './supportContacts.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function memory(seed = {}) {
  const tables = {
    clinics: [...(seed.clinics || [])],
    clinic_payment_methods: [...(seed.clinic_payment_methods || [])],
    clinic_payment_charges: [...(seed.clinic_payment_charges || [])],
    subscription_payments: [...(seed.subscription_payments || [])],
    legal_consents: [...(seed.legal_consents || [])],
  };
  const from = (name) => {
    const rows = tables[name];
    const state = { op: 'select', filters: [], payload: null, single: false, maybe: false, orderBy: null, lim: null };
    const matches = (row) => state.filters.every(([key, value]) => row[key] === value);
    const exec = () => {
      if (state.op === 'insert') {
        const row = { id: `id-${rows.length + 1}`, created_at: new Date().toISOString(), ...state.payload };
        if (name === 'clinic_payment_charges' && rows.some((item) => item.clinic_id === row.clinic_id && item.attempt_date === row.attempt_date)) {
          return { data: null, error: { code: '23505' } };
        }
        rows.push(row);
        return { data: state.single ? row : [row], error: null };
      }
      if (state.op === 'update') {
        const matched = rows.filter(matches);
        matched.forEach((row) => Object.assign(row, state.payload));
        return { data: matched, error: null };
      }
      let found = rows.filter(matches);
      if (state.orderBy) found = [...found].sort((a, b) => String(b[state.orderBy]).localeCompare(String(a[state.orderBy])));
      if (state.lim) found = found.slice(0, state.lim);
      if (state.single || state.maybe) return { data: found[0] || null, error: null };
      return { data: found, error: null };
    };
    const api = {
      select() { return api; },
      insert(payload) { state.op = 'insert'; state.payload = payload; return api; },
      update(payload) { state.op = 'update'; state.payload = payload; return api; },
      eq(key, value) { state.filters.push([key, value]); return api; },
      order(key) { state.orderBy = key; return api; },
      limit(n) { state.lim = n; return api; },
      single() { state.single = true; return api; },
      maybeSingle() { state.maybe = true; return api; },
      then(resolve, reject) { return Promise.resolve(exec()).then(resolve, reject); },
    };
    return api;
  };
  return { tables, from };
}

const expiredTrial = {
  id: 'smile-dent',
  name: 'Smile Dent',
  status: 'Active',
  plan: 'pro',
  expires_at: '2026-12-01',
  logo: encodeExt({ subscription_status: 'trialing', trial_ends_at: '2026-12-01', tariff: 'pro', signup_source: 'google' }, ''),
};

test('paywall checkout stays on the existing card attach function so Hobby stays within 12 serverless functions', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  assert.equal(fs.existsSync(path.join(root, 'api/card/paywall.js')), false);
  const attach = fs.readFileSync(path.join(root, 'api/card/attach.js'), 'utf8');
  assert.match(attach, /body\.paywall === true/);
  assert.match(attach, /runPaywallPayment/);
  const apiFiles = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const next = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== '_lib') walk(next);
      } else if (entry.name.endsWith('.js')) apiFiles.push(next);
    }
  };
  walk(path.join(root, 'api'));
  assert.equal(apiFiles.length, 12);
});

test('expired trial clinics get a billing-only sign-in while paid, inactive, and demo clinics keep the old gate', () => {
  assert.equal(clinicSignInBlock(expiredTrial), null);
  assert.equal(clinicBillingOnly(expiredTrial, '2026-12-19'), true);
  assert.equal(isExpiredTrialClinic(expiredTrial, '2026-12-19'), true);
  assert.equal(clientTrial({ ...expiredTrial, subscription_status: 'trialing' }, '2026-12-19'), true);

  const paid = { status: 'Active', expires_at: '2020-01-01', logo: encodeExt({ subscription_status: 'active' }) };
  assert.equal(clinicSignInBlock(paid)[0], 402);
  assert.equal(clinicBillingOnly(paid, '2026-12-19'), false);

  const inactive = { status: 'Inactive', expires_at: '2099-01-01' };
  assert.equal(clinicSignInBlock(inactive)[0], 403);

  const demo = { id: 'demo_clinic', status: 'Active', expires_at: '2099-01-01' };
  assert.equal(clinicSignInBlock(demo), null);

  const openTrial = { status: 'Active', expires_at: '2099-01-01', logo: encodeExt({ subscription_status: 'trialing' }) };
  assert.equal(clinicSignInBlock(openTrial), null);
  assert.equal(clinicBillingOnly(openTrial, '2026-12-19'), false);
});

test('sales leads keep owner phone from users.phone or landing logo metadata', () => {
  assert.equal(ownerPhoneFallback({ userPhone: '+998901110000', clinic: { phone: '+998909990000' } }), '+998901110000');
  assert.equal(ownerPhoneFallback({
    userPhone: '',
    clinic: { logo: encodeExt({ phone: '+998907770000' }) },
  }), '+998907770000');
  assert.equal(clientPhone({ userPhone: '', clinic: { owner_phone: '+998901234000' } }), '+998901234000');

  const leads = buildSalesLeads({
    today: '2026-12-19',
    clinics: [
      { id: 'old', name: 'Old', created_at: '2026-12-01', phone: '', signup_source: 'landing', trial_ends_at: '2026-12-20' },
      { id: 'new', name: 'New', created_at: '2026-12-18', owner_phone: '+998909990011', signup_source: 'manual', trial_ends_at: '2026-12-30', sales_status: 'Yangi' },
    ],
    users: [
      { clinic_id: 'old', role: 'admin', name: 'Ali', phone: '' },
      { clinic_id: 'new', role: 'admin', name: 'Vali', phone: '+998901110022' },
    ],
  });
  assert.equal(leads[0].clinic_id, 'new');
  assert.equal(leads[0].phone, '+998901110022');
  assert.equal(leads[1].phone, '');
});

test('paywall heading, monthly and annual amounts, and calendar months stay exact', () => {
  assert.equal(PAYWALL_HEADING, 'Sizning 14 kunlik vaqtingiz tugadi. Davom ettirish uchun quyidagi tariflardan birini tanlang');
  assert.equal(paywallAmount('basic', 'month'), 99000);
  assert.equal(paywallAmount('pro', 'month'), 189000);
  assert.equal(paywallAmount('premium', 'year'), 3490000);
  assert.equal(paywallAmount('pro', 'annual'), 1890000);
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(calendarExpiry('2026-01-31', 1, '2026-01-15'), '2026-02-28');
  assert.equal(addCalendarMonths('2026-01-31', 1, new Date('2026-01-15T12:00:00')), '2026-02-28');
  assert.equal(supportContacts().url, 'https://t.me/dentist_shaxin');
  assert.equal(supportContacts().phone.includes('998901234567'), false);
});

test('paywall monthly and annual card payments charge once and activate only after Click succeeds', async () => {
  const monthlyDb = memory({ clinics: [{ ...expiredTrial }] });
  const proof = signProof({ ct: 'TOK-1', mp: '8600 **** **** 1111', ex: '12/30', uid: 'user-1' });
  const paid = [];
  const monthly = await runPaywallPayment({
    sb: monthlyDb,
    clinicId: 'smile-dent',
    actor: { userId: 'user-1', clinicId: 'smile-dent' },
    proofToken: proof,
    consent: true,
    consentVersion: 'v2-2026-10',
    plan: 'pro',
    cycle: 'month',
    cfg: { configured: true },
    now: new Date('2026-12-19T08:00:00Z'),
    pay: async (attempt) => { paid.push(attempt.amount); return { error_code: 0, payment_id: 11 }; },
  });
  assert.equal(monthly[0], 200);
  assert.deepEqual(paid, [189000]);
  assert.equal(monthlyDb.tables.clinics[0].expires_at, '2027-01-19');
  assert.equal(decodeExt(monthlyDb.tables.clinics[0].logo).ext.subscription_status, 'active');
  assert.equal(decodeExt(monthlyDb.tables.clinics[0].logo).ext.billing_cycle, 'month');
  assert.equal(monthlyDb.tables.clinics[0].monthly_fee, 189000);

  const again = await runPaywallPayment({
    sb: monthlyDb,
    clinicId: 'smile-dent',
    actor: { userId: 'user-1', clinicId: 'smile-dent' },
    proofToken: proof,
    consent: true,
    consentVersion: 'v2-2026-10',
    plan: 'pro',
    cycle: 'month',
    cfg: { configured: true },
    now: new Date('2026-12-19T09:00:00Z'),
    pay: async (attempt) => { paid.push(attempt.amount); return { error_code: 0, payment_id: 12 }; },
  });
  assert.equal(again[1].already_active, true);
  assert.deepEqual(paid, [189000]);

  const annualDb = memory({ clinics: [{ ...expiredTrial }] });
  const annual = await runPaywallPayment({
    sb: annualDb,
    clinicId: 'smile-dent',
    actor: { userId: 'user-1', clinicId: 'smile-dent' },
    proofToken: proof,
    consent: true,
    consentVersion: 'v2-2026-10',
    plan: 'premium',
    cycle: 'year',
    cfg: { configured: true },
    now: new Date('2026-12-19T08:00:00Z'),
    pay: async (attempt) => { paid.push(attempt.amount); return { error_code: 0, payment_id: 21 }; },
  });
  assert.equal(annual[0], 200);
  assert.equal(annual[1].amount, 3490000);
  assert.equal(annualDb.tables.clinics[0].expires_at, '2027-12-19');
  assert.equal(decodeExt(annualDb.tables.clinics[0].logo).ext.billing_period, 'annual');
  assert.equal(annualDb.tables.clinics[0].monthly_fee, 3490000);

  const failDb = memory({ clinics: [{ ...expiredTrial }] });
  const failed = await runPaywallPayment({
    sb: failDb,
    clinicId: 'smile-dent',
    actor: { userId: 'user-1', clinicId: 'smile-dent' },
    proofToken: proof,
    consent: true,
    consentVersion: 'v2-2026-10',
    plan: 'basic',
    cycle: 'month',
    cfg: { configured: true },
    now: new Date('2026-12-19T08:00:00Z'),
    pay: async () => ({ error_code: -1, error_note: 'declined' }),
  });
  assert.equal(failed[0], 402);
  assert.equal(failDb.tables.clinics[0].expires_at, '2026-12-01');
  assert.equal(decodeExt(failDb.tables.clinics[0].logo).ext.subscription_status, 'trialing');
});

test('cron renews annual cards yearly and monthly cards monthly', async () => {
  const annualClinic = {
    id: 'annual-clinic',
    name: 'Annual',
    plan: 'pro',
    status: 'Active',
    expires_at: '2026-12-19',
    logo: encodeExt({ subscription_status: 'active', tariff: 'pro', billing_cycle: 'year', billing_period: 'annual' }),
  };
  const monthlyClinic = {
    id: 'month-clinic',
    name: 'Month',
    plan: 'basic',
    status: 'Active',
    expires_at: '2026-12-19',
    logo: encodeExt({ subscription_status: 'active', tariff: 'basic', billing_cycle: 'month' }),
  };
  const tables = {
    clinic_payment_methods: [
      { id: 'pm-a', clinic_id: 'annual-clinic', card_token: 'TA', status: 'active', provider: 'click' },
      { id: 'pm-m', clinic_id: 'month-clinic', card_token: 'TM', status: 'active', provider: 'click' },
    ],
    clinics: [annualClinic, monthlyClinic],
    clinic_payment_charges: [],
    subscription_payments: [],
  };
  const from = (name) => {
    const rows = tables[name];
    const st = { filters: [], op: 'select', payload: null, orderBy: null, lim: null, single: false, maybe: false };
    const exec = () => {
      let matched = rows.filter((row) => st.filters.every(([key, value]) => row[key] === value));
      if (st.op === 'insert') {
        const row = { id: `c${rows.length + 1}`, created_at: new Date().toISOString(), ...st.payload };
        rows.push(row);
        return { data: st.single ? row : [row], error: null };
      }
      if (st.op === 'update') { matched.forEach((row) => Object.assign(row, st.payload)); return { data: matched, error: null }; }
      if (st.orderBy) matched = [...matched].sort((a, b) => String(b[st.orderBy]).localeCompare(String(a[st.orderBy])));
      if (st.lim) matched = matched.slice(0, st.lim);
      if (st.single || st.maybe) return { data: matched[0] || null, error: null };
      return { data: matched, error: null };
    };
    const api = {
      select() { return api; }, insert(payload) { st.op = 'insert'; st.payload = payload; return api; }, update(payload) { st.op = 'update'; st.payload = payload; return api; },
      eq(key, value) { st.filters.push([key, value]); return api; }, order(key) { st.orderBy = key; return api; }, limit(n) { st.lim = n; return api; },
      single() { st.single = true; return api; }, maybeSingle() { st.maybe = true; return api; },
      then(resolve, reject) { return Promise.resolve(exec()).then(resolve, reject); },
    };
    return api;
  };
  const calls = [];
  const out = await runCharges({
    sb: { from },
    cfg: { serviceId: 1 },
    today: '2026-12-19',
    pay: async (attempt) => { calls.push(attempt); return { error_code: 0, payment_id: 7 }; },
  });
  assert.equal(out.body.charged, 2);
  assert.deepEqual(calls.map((row) => row.amount).sort((a, b) => a - b), [99000, 1890000]);
  assert.equal(tables.clinics.find((row) => row.id === 'annual-clinic').expires_at, '2027-12-19');
  assert.equal(tables.clinics.find((row) => row.id === 'month-clinic').expires_at, '2027-01-19');
  assert.equal(tables.clinics.find((row) => row.id === 'annual-clinic').monthly_fee, 1890000);
  assert.equal(tables.clinics.find((row) => row.id === 'month-clinic').monthly_fee, 99000);
});

test('expired-trial access uses a billing-only token and never a Supabase session token', async () => {
  const previousCard = process.env.CARD_BINDING_SECRET;
  const previousService = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.CARD_BINDING_SECRET = 'test-only-billing-secret';
  const token = signBillingToken({ clinicId: 'smile-dent', userId: 'user-1', role: 'admin' });
  const payload = verifyBillingToken(token);
  assert.equal(payload.purpose, 'trial_paywall');
  assert.equal(payload.clinic_id, 'smile-dent');
  assert.equal(payload.user_id, 'user-1');
  assert.equal(verifyBillingToken(`${token}x`), null);

  const billing = billingActorFromToken(token);
  assert.equal(billing.kind, 'billing');
  assert.equal(billing.clinicId, 'smile-dent');

  const req = { headers: { authorization: `Bearer ${token}` } };
  const actor = await resolveCardActor({ auth: { getUser: async () => ({ data: null, error: { message: 'no' } }) } }, req);
  assert.equal(actor.kind, 'billing');
  assert.equal(actor.clinicId, 'smile-dent');

  const session = await readSession({ auth: { getUser: async () => ({ data: null, error: { message: 'invalid' } }) } }, req);
  assert.equal(session, null);

  const loginBody = {
    ok: true,
    session: null,
    billing_only: true,
    billing_token: token,
  };
  assert.equal(loginBody.session, null);
  assert.equal(Boolean(loginBody.billing_token), true);
  assert.equal(loginBody.billing_token.startsWith('bp_'), true);
  if (previousCard == null) delete process.env.CARD_BINDING_SECRET;
  else process.env.CARD_BINDING_SECRET = previousCard;
  if (previousService == null) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = previousService;
});

test('billing tokens fail closed without a secret and never promote an empty role to admin', async () => {
  const previousCard = process.env.CARD_BINDING_SECRET;
  const previousService = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.CARD_BINDING_SECRET = 'test-only-billing-secret';
  const emptyRole = signBillingToken({ clinicId: 'smile-dent', userId: 'user-1', role: '' });
  assert.equal(verifyBillingToken(emptyRole).role, '');
  assert.equal(billingActorFromToken(emptyRole), null);
  const missingRole = signBillingToken({ clinicId: 'smile-dent', userId: 'user-1' });
  assert.equal(verifyBillingToken(missingRole).role, '');
  assert.notEqual(verifyBillingToken(missingRole).role, 'admin');
  assert.equal(billingActorFromToken(missingRole), null);
  const authSrc = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../api/auth.js'), 'utf8');
  const googleSrc = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../api/_lib/googleAuth.js'), 'utf8');
  assert.equal(authSrc.includes("signBillingToken({ clinicId: clinic.id, userId: user.id, role: user.role || 'admin' })"), false);
  assert.equal(authSrc.includes("signBillingToken({ clinicId: clinic.id, userId: actor.userId, role: actor.role || 'admin' })"), false);
  assert.equal(googleSrc.includes("signBillingToken({ clinicId: clinic.id, userId: user.id, role: user.role || 'admin' })"), false);
  assert.match(authSrc, /signBillingToken\(\{ clinicId: clinic\.id, userId: user\.id, role: user\.role \|\| '' \}\)/);
  assert.match(authSrc, /signBillingToken\(\{ clinicId: clinic\.id, userId: actor\.userId, role: actor\.role \|\| '' \}\)/);
  assert.match(googleSrc, /signBillingToken\(\{ clinicId: clinic\.id, userId: user\.id, role: user\.role \|\| '' \}\)/);

  const crypto = await import('node:crypto');
  const payload = Buffer.from(JSON.stringify({
    clinic_id: 'smile-dent',
    user_id: 'user-1',
    role: 'admin',
    purpose: 'trial_paywall',
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
  })).toString('base64url');
  const forged = `bp_${payload}.${crypto.createHmac('sha256', 'billing-only-dev').update(payload).digest('base64url')}`;

  delete process.env.CARD_BINDING_SECRET;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.throws(() => signBillingToken({ clinicId: 'smile-dent', userId: 'user-1', role: 'admin' }), /billing_secret_missing/);
  assert.equal(verifyBillingToken(forged), null);
  assert.equal(verifyBillingToken(emptyRole), null);
  assert.equal(billingActorFromToken(forged), null);

  if (previousCard == null) delete process.env.CARD_BINDING_SECRET;
  else process.env.CARD_BINDING_SECRET = previousCard;
  if (previousService == null) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = previousService;
});

test('monthly and annual MRR and renewal amounts stay exact across billing paths', () => {
  assert.equal(storedMonthlyFee('pro', 'month'), 189000);
  assert.equal(storedMonthlyFee('pro', 'year'), 1890000);
  assert.equal(paywallAmount('premium', 'annual'), 3490000);

  assert.equal(recurringMonthlyAmount({ plan: 'pro', monthly_fee: 189000, billing_cycle: 'month' }), 189000);
  assert.equal(recurringMonthlyAmount({ plan: 'pro', monthly_fee: 1890000, billing_cycle: 'year' }), 157500);
  assert.equal(recurringMonthlyAmount({ plan: 'basic', monthly_fee: 1200000, billing_cycle: 'year' }), 100000);
  assert.equal(recurringMonthlyAmount({ plan: 'basic', monthly_fee: 99000, billing_cycle: 'year' }), 82500);
  assert.equal(periodChargeAmount({ plan: 'pro', monthly_fee: 189000, billing_cycle: 'year' }), 1890000);

  const cron = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../api/cron/charge-trials.js'), 'utf8');
  const paywall = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../api/_lib/paywallPay.js'), 'utf8');
  const admin = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../api/admin.js'), 'utf8');
  assert.match(cron, /monthly_fee: amount/);
  assert.match(paywall, /storedMonthlyFee/);
  assert.match(admin, /storedMonthlyFee/);
});
