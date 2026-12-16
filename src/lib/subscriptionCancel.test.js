import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runCharges } from '../../api/cron/charge-trials.js';
import { decodeExt, encodeExt } from '../../api/_lib/clinicExt.js';
import { cancelOrResumeSubscription } from '../../api/_lib/cancelSubscription.js';
import { clinicExpired, clinicSignInBlock } from '../../api/_lib/payments.js';
import { countsTowardMrr, normalizeClinicBilling, resolveLifecycle, summarizeMrr } from '../utils/superAdminBilling.js';
import {
  cancelConfirmText,
  cancelExt,
  canceledActiveText,
  isCanceledSubscription,
  omitSubscriptionControl,
  resumeExt,
} from './subscriptionCancel.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('isCanceledSubscription matches status, spelling, case, and a cancel stamp', () => {
  assert.equal(isCanceledSubscription({ subscription_status: 'active' }), false);
  assert.equal(isCanceledSubscription({ subscription_status: 'trialing', trial_ends_at: '2026-12-30' }), false);
  assert.equal(isCanceledSubscription({ status: 'Active', subscription_status: 'canceled' }), true);
  assert.equal(isCanceledSubscription({ subscription_status: 'Cancelled' }), true);
  assert.equal(isCanceledSubscription({ subscription_status: 'CANCELED' }), true);
  assert.equal(isCanceledSubscription({ status: 'cancelled' }), true);
  assert.equal(isCanceledSubscription({ subscription_status: 'trialing', canceled_at: '2026-12-16T08:00:00.000Z' }), true);
  assert.equal(isCanceledSubscription({ subscription_status: 'active', cancelled_at: '2026-12-16T08:00:00.000Z' }), true);
  assert.equal(isCanceledSubscription({ subscription_status: 'active', cancel_at_period_end: true }), true);
  assert.equal(isCanceledSubscription({ ext: { subscription_status: 'canceled' } }), true);
  assert.equal(isCanceledSubscription({ canceled_at: '' }), false);
  assert.equal(isCanceledSubscription(null), false);
});

test('cancel copy names the trial and the paid period, and the badge keeps the end date', () => {
  const trial = { subscription_status: 'trialing', trial_ends_at: '2026-12-30', expires_at: '2026-12-30' };
  const paid = { subscription_status: 'active', expires_at: '2027-01-18', last_payment_date: '2026-12-18' };
  assert.equal(cancelConfirmText(trial), 'Sinov tugagach kartadan pul yechilmaydi, kirish 30.12.2026 gacha saqlanadi');
  assert.equal(cancelConfirmText(paid), 'Keyingi davr uchun pul yechilmaydi, kirish 18.01.2027 gacha saqlanadi');
  const canceled = cancelExt({ subscription_status: 'trialing', trial_ends_at: '2026-12-30' }, {
    userId: 'user-1', role: 'owner', at: '2026-12-16T08:00:00.000Z',
  });
  assert.equal(canceled.changed, true);
  assert.equal(canceled.ext.subscription_status, 'canceled');
  assert.equal(canceled.ext.cancel_at_period_end, true);
  assert.equal(canceled.ext.canceled_by, 'user-1');
  assert.equal(canceled.ext.canceled_from_status, 'trialing');
  assert.equal(canceledActiveText({ ...trial, ...canceled.ext }), 'Bekor qilingan · 30.12.2026 gacha faol');
  const again = cancelExt(canceled.ext, { userId: 'user-2', role: 'admin', at: '2026-12-20T00:00:00.000Z' });
  assert.equal(again.changed, false);
  assert.equal(again.ext.canceled_at, '2026-12-16T08:00:00.000Z');
  assert.equal(again.ext.canceled_by, 'user-1');
});

test('resume restores the previous phase and refuses a finished period', () => {
  const ext = cancelExt({ subscription_status: 'trialing', tariff: 'pro' }, {
    userId: 'user-1', role: 'admin', at: '2026-12-16T08:00:00.000Z',
  }).ext;
  const clinic = { status: 'Active', expires_at: '2026-12-30', trial_ends_at: '2026-12-30' };
  const back = resumeExt(ext, clinic, '2026-12-16');
  assert.equal(back.error, null);
  assert.equal(back.ext.subscription_status, 'trialing');
  assert.equal(back.ext.canceled_at, undefined);
  assert.equal(back.ext.cancel_at_period_end, undefined);
  assert.equal(isCanceledSubscription({ ext: back.ext, ...back.ext }), false);
  const late = resumeExt(ext, clinic, '2026-12-31');
  assert.equal(late.error, 'period_ended');
  assert.equal(late.changed, false);
  const idle = resumeExt({ subscription_status: 'active' }, clinic, '2026-12-16');
  assert.equal(idle.changed, false);
});

test('a canceled clinic keeps access until expires_at', () => {
  const open = { status: 'Active', expires_at: '2099-01-01', subscription_status: 'canceled', canceled_at: '2026-12-16T00:00:00.000Z' };
  assert.equal(clinicExpired(open, '2026-12-16'), false);
  assert.equal(clinicSignInBlock(open), null);
  const ended = { ...open, expires_at: '2020-01-01' };
  assert.equal(clinicExpired(ended, '2026-12-16'), true);
  assert.equal(clinicSignInBlock(ended)[0], 402);
});

test('settings saves do not write subscription control fields back', () => {
  const payload = omitSubscriptionControl({
    name: 'EvroDent Demo',
    subscription_status: 'trialing',
    canceled_at: '2026-12-16T00:00:00.000Z',
    cancel_at_period_end: true,
    phone: '+998',
  });
  assert.equal(payload.name, 'EvroDent Demo');
  assert.equal(payload.phone, '+998');
  assert.equal('subscription_status' in payload, false);
  assert.equal('canceled_at' in payload, false);
  const settings = fs.readFileSync(path.join(root, 'src/pages/Settings.jsx'), 'utf8');
  const auth = fs.readFileSync(path.join(root, 'api/auth.js'), 'utf8');
  assert.match(settings, /omitSubscriptionControl/);
  assert.match(auth, /action === 'cancel-subscription'\) out = await cancelOrResumeSubscription\(sb, await actorFrom\(req, sb\), 'cancel'\)/);
  assert.doesNotMatch(auth, /cancelOrResumeSubscription\([^)]*bodyOf/);
  assert.match(fs.readFileSync(path.join(root, 'api/_lib/registerV3.js'), 'utf8'), /'canceled_at'/);
  assert.match(fs.readFileSync(path.join(root, 'src/api/base44Client.jsx'), 'utf8'), /'canceled_at'/);
});

function memorySb(seed, rpcResult = { ok: true }) {
  const tables = structuredClone(seed);
  const calls = { rpc: 0, updates: 0 };
  const from = (name) => {
    const rows = tables[name] || (tables[name] = []);
    const st = { filters: [], op: 'select', payload: null, single: false };
    const exec = () => {
      const matched = rows.filter((row) => st.filters.every(([key, value]) => row[key] === value));
      if (st.op === 'update') {
        calls.updates += 1;
        matched.forEach((row) => Object.assign(row, st.payload));
        return { data: matched, error: null };
      }
      if (st.single) return { data: matched[0] || null, error: null };
      return { data: matched, error: null };
    };
    const chain = {
      select() { return chain; },
      update(payload) { st.op = 'update'; st.payload = payload; return chain; },
      eq(key, value) { st.filters.push([key, value]); return chain; },
      maybeSingle() { st.single = true; return chain; },
      then(resolve, reject) { return Promise.resolve(exec()).then(resolve, reject); },
    };
    return chain;
  };
  return {
    tables,
    calls,
    sb: {
      from,
      rpc() {
        calls.rpc += 1;
        if (rpcResult instanceof Error) return Promise.resolve({ data: null, error: rpcResult });
        return Promise.resolve({ data: rpcResult, error: null });
      },
    },
  };
}

const actor = (role, clinicId = 'clinic-a') => ({
  userId: role === 'owner' ? 'user-owner' : 'user-admin',
  clinicId,
  role,
  admin: role === 'owner' || role === 'admin',
  platform: false,
});

function clinicRow(id, ext, extra = {}) {
  return {
    id,
    name: id,
    plan: 'pro',
    status: 'Active',
    expires_at: '2026-12-30',
    monthly_fee: 189000,
    last_payment_date: null,
    logo: encodeExt(ext, 'LOGO'),
    ...extra,
  };
}

test('cancel endpoint uses the session clinic, the owner role, and is idempotent', async () => {
  const seed = {
    clinics: [
      clinicRow('clinic-a', { subscription_status: 'trialing', trial_ends_at: '2026-12-30', tariff: 'pro' }),
      clinicRow('clinic-b', { subscription_status: 'active', tariff: 'pro' }, { expires_at: '2027-02-01' }),
    ],
  };
  const db = memorySb(seed);
  const now = new Date('2026-12-16T08:30:00.000Z');
  const [status, body] = await cancelOrResumeSubscription(db.sb, actor('owner'), 'cancel', { now, today: '2026-12-16' });
  assert.equal(status, 200);
  assert.equal(body.clinic_id, 'clinic-a');
  assert.equal(body.idempotent, false);
  assert.equal(body.subscription_status, 'canceled');
  assert.equal(body.cancel_at_period_end, true);
  assert.equal(body.canceled_by, 'user-owner');
  const saved = decodeExt(db.tables.clinics.find((row) => row.id === 'clinic-a').logo);
  assert.equal(saved.rawLogo, 'LOGO');
  assert.equal(saved.ext.canceled_at, now.toISOString());
  assert.equal(saved.ext.canceled_from_status, 'trialing');
  assert.equal(decodeExt(db.tables.clinics.find((row) => row.id === 'clinic-b').logo).ext.subscription_status, 'active');
  assert.equal(db.tables.clinics.find((row) => row.id === 'clinic-a').expires_at, '2026-12-30');

  const again = await cancelOrResumeSubscription(db.sb, actor('admin'), 'cancel', {
    now: new Date('2026-12-20T00:00:00.000Z'),
    today: '2026-12-20',
  });
  assert.equal(again[0], 200);
  assert.equal(again[1].idempotent, true);
  assert.equal(again[1].canceled_at, now.toISOString());
  assert.equal(db.calls.updates, 1);

  const doctor = memorySb(seed);
  const blocked = await cancelOrResumeSubscription(doctor.sb, { ...actor('doctor'), admin: false, role: 'doctor' }, 'cancel');
  assert.equal(blocked[0], 403);
  assert.equal(doctor.calls.rpc, 0);
  assert.equal(doctor.calls.updates, 0);

  const missing = await cancelOrResumeSubscription(db.sb, null, 'cancel');
  assert.equal(missing[0], 401);
  const platform = await cancelOrResumeSubscription(db.sb, { ...actor('admin'), platform: true, role: 'superadmin' }, 'cancel');
  assert.equal(platform[0], 403);

  const limited = memorySb(seed, { ok: false, reason: 'limit' });
  const rate = await cancelOrResumeSubscription(limited.sb, actor('owner'), 'cancel', { now, today: '2026-12-16' });
  assert.equal(rate[0], 429);
  assert.equal(limited.calls.updates, 0);

  const resumed = await cancelOrResumeSubscription(db.sb, actor('owner'), 'resume', { now, today: '2026-12-16' });
  assert.equal(resumed[0], 200);
  assert.equal(resumed[1].subscription_status, 'trialing');
  assert.equal(isCanceledSubscription(decodeExt(db.tables.clinics.find((row) => row.id === 'clinic-a').logo).ext), false);

  const ended = memorySb({
    clinics: [clinicRow('clinic-a', {
      subscription_status: 'canceled', canceled_at: now.toISOString(), cancel_at_period_end: true, canceled_from_status: 'active',
    }, { expires_at: '2026-12-01' })],
  });
  const late = await cancelOrResumeSubscription(ended.sb, actor('owner'), 'resume', { now, today: '2026-12-16' });
  assert.equal(late[0], 409);
  assert.equal(late[1].error, 'period_ended');
  assert.equal(ended.calls.updates, 0);
});

function chargeDb(seed) {
  const tables = structuredClone(seed);
  let seq = 0;
  const from = (name) => {
    const rows = tables[name];
    const st = { filters: [], op: 'select', payload: null, orderBy: null, lim: null, single: false, maybe: false };
    const exec = () => {
      let matched = rows.filter((row) => st.filters.every(([key, value]) => row[key] === value));
      if (st.op === 'insert') {
        const row = { id: `id${++seq}`, created_at: new Date(Date.now() + seq).toISOString(), ...st.payload };
        if (name === 'clinic_payment_charges' && rows.some((existing) => (existing.clinic_id === row.clinic_id && existing.attempt_date === row.attempt_date) || existing.transaction_parameter === row.transaction_parameter)) {
          return { data: null, error: { code: '23505' } };
        }
        rows.push(row);
        return { data: st.single ? row : [row], error: null };
      }
      if (st.op === 'update') {
        matched.forEach((row) => Object.assign(row, st.payload));
        return { data: matched, error: null };
      }
      if (st.orderBy) matched = [...matched].sort((a, b) => String(b[st.orderBy]).localeCompare(String(a[st.orderBy])));
      if (st.lim) matched = matched.slice(0, st.lim);
      if (st.single || st.maybe) return { data: matched[0] || null, error: null };
      return { data: matched, error: null };
    };
    const chain = {
      select() { return chain; },
      insert(payload) { st.op = 'insert'; st.payload = payload; return chain; },
      update(payload) { st.op = 'update'; st.payload = payload; return chain; },
      eq(key, value) { st.filters.push([key, value]); return chain; },
      order(key) { st.orderBy = key; return chain; },
      limit(n) { st.lim = n; return chain; },
      single() { st.single = true; return chain; },
      maybeSingle() { st.maybe = true; return chain; },
      then(resolve, reject) { return Promise.resolve(exec()).then(resolve, reject); },
    };
    return chain;
  };
  return { sb: { from }, tables };
}

test('charge cron skips every canceled spelling and still charges a live trial', async () => {
  const row = (id, ext, extra = {}) => ({
    id,
    name: id,
    plan: ext.tariff || 'pro',
    status: 'Active',
    expires_at: extra.expires_at || ext.trial_ends_at || '2026-10-18',
    logo: encodeExt(ext, 'LOGO'),
    ...extra,
  });
  const seed = {
    clinic_payment_methods: [
      { id: 'pm-live', clinic_id: 'live', card_token: 'LIVE', status: 'active', provider: 'click' },
      { id: 'pm-us', clinic_id: 'us', card_token: 'US', status: 'active', provider: 'click' },
      { id: 'pm-uk', clinic_id: 'uk', card_token: 'UK', status: 'active', provider: 'click' },
      { id: 'pm-stamp', clinic_id: 'stamp', card_token: 'STAMP', status: 'active', provider: 'click' },
      { id: 'pm-flag', clinic_id: 'flag', card_token: 'FLAG', status: 'active', provider: 'click' },
      { id: 'pm-column', clinic_id: 'column', card_token: 'COL', status: 'active', provider: 'click' },
    ],
    clinics: [
      row('live', { subscription_status: 'trialing', trial_ends_at: '2026-10-18', tariff: 'pro' }),
      row('us', { subscription_status: 'canceled', trial_ends_at: '2026-10-18', canceled_at: '2026-10-01T00:00:00.000Z', tariff: 'pro' }),
      row('uk', { subscription_status: 'Cancelled', trial_ends_at: '2026-10-18', tariff: 'basic' }),
      row('stamp', { subscription_status: 'trialing', trial_ends_at: '2026-10-18', canceled_at: '2026-10-10T00:00:00.000Z', tariff: 'pro' }),
      row('flag', { subscription_status: 'active', cancel_at_period_end: true, tariff: 'pro' }, { expires_at: '2026-10-18' }),
      row('column', { subscription_status: 'active', tariff: 'pro' }, { status: 'cancelled', expires_at: '2026-10-18' }),
    ],
    clinic_payment_charges: [],
    subscription_payments: [],
  };
  const calls = [];
  const out = await runCharges({
    sb: chargeDb(seed).sb,
    cfg: { serviceId: 1 },
    today: '2026-10-18',
    pay: async (attempt) => {
      calls.push(attempt);
      return { error_code: 0, error_note: 'Success', payment_id: 1, payment_status: 1 };
    },
  });
  assert.deepEqual(calls.map((call) => call.cardToken), ['LIVE']);
  assert.equal(out.body.charged, 1);
  assert.equal(out.body.failed, 0);
  assert.ok(out.body.skipped >= 5);
});

test('lifecycle shows Bekor qilingan until the period ends and MRR drops immediately', () => {
  const now = new Date(2026, 11, 14, 12, 0, 0);
  const pending = resolveLifecycle({
    status: 'Active',
    subscription_status: 'canceled',
    canceled_at: '2026-12-10T03:00:00.000Z',
    cancel_at_period_end: true,
    canceled_from_status: 'active',
    expires_at: '2026-12-18',
    last_payment_date: '2026-11-18',
  }, now);
  assert.equal(pending.key, 'canceled');
  assert.equal(pending.label, 'Bekor qilingan');
  assert.equal(countsTowardMrr({
    id: 'churn',
    plan: 'pro',
    monthly_fee: 189000,
    status: 'Active',
    subscription_status: 'active',
    canceled_at: '2026-12-10T03:00:00.000Z',
    expires_at: '2027-06-01',
    last_payment_date: '2026-12-01',
  }, now), false);

  const ended = resolveLifecycle({
    status: 'Active',
    subscription_status: 'canceled',
    canceled_at: '2026-01-01T00:00:00.000Z',
    expires_at: '2026-02-01',
  }, now);
  assert.equal(ended.key, 'expired');
  assert.equal(ended.canceled, true);

  const active = {
    id: 'paid',
    plan: 'pro',
    monthly_fee: 189000,
    status: 'Active',
    subscription_status: 'active',
    expires_at: '2027-06-01',
    last_payment_date: '2026-12-01',
  };
  const churn = {
    id: 'churn',
    plan: 'pro',
    monthly_fee: 189000,
    status: 'Active',
    subscription_status: 'canceled',
    canceled_at: '2026-12-10T03:00:00.000Z',
    expires_at: '2027-06-01',
    last_payment_date: '2026-12-01',
  };
  assert.equal(summarizeMrr([active], now).total, 189000);
  assert.equal(summarizeMrr([active, churn], now).total, 189000);

  const form = normalizeClinicBilling({
    subscription_status: 'canceled',
    plan: 'pro',
    monthly_fee: 189000,
    expires_at: '2027-01-01',
  }, now);
  assert.equal(form.subscription_status, 'canceled');
  assert.equal(form.cancel_at_period_end, true);
  assert.ok(form.canceled_at);
  const reactivated = normalizeClinicBilling({ ...form, subscription_status: 'active' }, now);
  assert.equal(reactivated.subscription_status, 'active');
  assert.equal(reactivated.canceled_at, undefined);
  assert.equal(reactivated.cancel_at_period_end, undefined);
});
