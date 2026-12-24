import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { isTrialChargeDue, trialEndDate } from '../../api/_lib/dates.js';
import { registerV3 } from '../../api/_lib/registerV3.js';
import { signupV3Enabled } from '../../api/_lib/signupFlag.js';
import { createSignupSession } from '../../api/_lib/signupSession.js';
import { PLAN_PRICES_UZS } from '../../api/_lib/plans.js';
import { clinicSignInBlock } from '../../api/_lib/payments.js';
import {
  CLINIC_ID_FALLBACK,
  nextClinicId,
  normClinicId,
  slugifyClinicName,
} from './clinicSlug.js';
import {
  cardActor,
  cardFingerprint,
  concealLoginBlock,
  consentRow,
  consentRowError,
  containsPan,
  enforceLimits,
  publicCardError,
  rateDecision,
  trialCardDecision,
  CARD_LIMITS,
} from './signupRules.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function norm(id) {
  return String(id || '').toLowerCase().replace(/-/g, '_');
}

function memoryDb(seed = {}) {
  const tables = {
    clinics: [...(seed.clinics || [])],
    users: [...(seed.users || [])],
    legal_consents: [],
    signup_sessions: [...(seed.signup_sessions || [])],
  };
  const from = (name) => {
    const rows = tables[name];
    const state = { op: 'select', filters: [], payload: null, single: false };
    const matches = (row) => state.filters.every(([op, key, value]) => {
      if (op === 'eq') return row[key] === value;
      return true;
    });
    const exec = () => {
      if (state.op === 'insert') {
        const row = { ...state.payload };
        if (name === 'clinics' && rows.some((item) => norm(item.id) === norm(row.id))) {
          return { data: null, error: { code: '23505' } };
        }
        if (name === 'users' && rows.some((item) => item.clinic_id === row.clinic_id && String(item.username).toLowerCase() === String(row.username).toLowerCase())) {
          return { data: null, error: { code: '23505' } };
        }
        rows.push(row);
        return { data: row, error: null };
      }
      if (state.op === 'delete') {
        for (let i = rows.length - 1; i >= 0; i -= 1) if (matches(rows[i])) rows.splice(i, 1);
        return { data: null, error: null };
      }
      const found = rows.filter(matches);
      if (state.single) return { data: found[0] || null, error: null };
      return { data: found, error: null };
    };
    const api = {
      select() { return api; },
      insert(payload) { state.op = 'insert'; state.payload = payload; return api; },
      delete() { state.op = 'delete'; return api; },
      eq(key, value) { state.filters.push(['eq', key, value]); return api; },
      ilike() { return api; },
      limit() { return api; },
      maybeSingle() { state.single = true; return api; },
      then(resolve, reject) { return Promise.resolve(exec()).then(resolve, reject); },
    };
    return api;
  };
  return {
    tables,
    from,
    rpc: async (fn, args) => {
      if (fn === 'clinic_norm_ids') {
        const prefix = String(args.p_prefix || '');
        return { data: tables.clinics.map((row) => row.id).filter((id) => norm(id).startsWith(prefix)), error: null };
      }
      if (fn === 'consume_signup_session') {
        const row = tables.signup_sessions.find((item) => item.token_hash === args.p_token_hash && !item.consumed_at && new Date(item.expires_at) > new Date());
        if (!row) return { data: { ok: false }, error: null };
        row.consumed_at = new Date().toISOString();
        return { data: { ok: true, session: { ...row } }, error: null };
      }
      return { data: null, error: { message: 'missing rpc' } };
    },
  };
}

test('clinic slugs transliterate Uzbek and Russian and stay url-safe', () => {
  assert.equal(slugifyClinicName('Smile Dent'), 'smile-dent');
  assert.equal(slugifyClinicName('  Smile   ---  Dent '), 'smile-dent');
  assert.equal(slugifyClinicName("O‘zbek g‘isht"), 'ozbek-gisht');
  assert.equal(slugifyClinicName("O'zbek"), 'ozbek');
  assert.equal(slugifyClinicName('Тошкент'), 'toshkent');
  assert.equal(slugifyClinicName('Шўрчи'), 'shorchi');
  assert.equal(slugifyClinicName('Ёш'), 'yosh');
  assert.equal(slugifyClinicName('Янги юлдуз'), 'yangi-yulduz');
  assert.equal(slugifyClinicName('Ҳаёт'), 'hayot');
  assert.equal(slugifyClinicName('Қишлоқ'), 'qishloq');
  assert.equal(slugifyClinicName('Ғалаба'), 'galaba');
  assert.equal(slugifyClinicName('Чой'), 'choy');
  assert.equal(slugifyClinicName('!!!'), CLINIC_ID_FALLBACK);
  assert.equal(slugifyClinicName('a'.repeat(80)).length <= 40, true);
  assert.equal(slugifyClinicName('a'.repeat(80)).endsWith('-'), false);
});

test('taken and reserved clinic ids get the next suffix, and - equals _', () => {
  assert.equal(normClinicId('ava-dent'), normClinicId('ava_dent'));
  assert.equal(nextClinicId('Smile Dent', []), 'smile-dent');
  assert.equal(nextClinicId('Smile Dent', [normClinicId('smile_dent')]), 'smile-dent-2');
  assert.equal(nextClinicId('Smile Dent', ['smile_dent', 'smile_dent_2']), 'smile-dent-3');
  assert.equal(nextClinicId('admin', []), 'admin-2');
  assert.equal(nextClinicId('API', []), 'api-2');
  assert.equal(nextClinicId('www', []), 'www-2');
  assert.equal(nextClinicId('login', []), 'login-2');
  assert.equal(nextClinicId('register', []), 'register-2');
  assert.equal(nextClinicId('superadmin', []), 'superadmin-2');
  assert.equal(nextClinicId('demo_clinic', ['other']), 'demo-clinic');
});

test('a trial started between 00:00 and 05:00 Tashkent still lasts 14 Tashkent days', () => {
  const justAfterMidnight = new Date('2026-12-07T19:00:00.000Z');
  const beforeFive = new Date('2026-12-07T23:59:59.000Z');
  const atFive = new Date('2026-12-08T00:00:00.000Z');
  const previousEvening = new Date('2026-12-07T18:59:59.000Z');
  assert.equal(trialEndDate(justAfterMidnight), '2026-12-22');
  assert.equal(trialEndDate(beforeFive), '2026-12-22');
  assert.equal(trialEndDate(atFive), '2026-12-22');
  assert.equal(trialEndDate(previousEvening), '2026-12-21');
  const utcBug = new Date(Date.UTC(justAfterMidnight.getUTCFullYear(), justAfterMidnight.getUTCMonth(), justAfterMidnight.getUTCDate() + 14)).toISOString().slice(0, 10);
  assert.equal(utcBug, '2026-12-21');
  assert.equal(isTrialChargeDue('2026-12-22', '2026-12-21'), false);
  assert.equal(isTrialChargeDue('2026-12-22', '2026-12-22'), true);
  assert.equal(isTrialChargeDue('2026-12-22', '2026-12-23'), true);
  assert.equal(isTrialChargeDue('', '2026-12-22'), false);
});

test('card limits, consent, and login concealment', async () => {
  assert.equal(CARD_LIMITS.request.phone.minGapSeconds >= 60, true);
  assert.equal(CARD_LIMITS.request.card.limit, 5);
  assert.deepEqual(rateDecision({ hits: 5, limit: 5, withinGap: false }), { ok: true, hits: 5 });
  assert.equal(rateDecision({ hits: 6, limit: 5 }).ok, false);
  assert.equal(rateDecision({ hits: 1, limit: 5, withinGap: true }).reason, 'gap');
  assert.equal(publicCardError('click_error'), 'card_rejected');
  assert.equal(publicCardError('too_many_requests'), 'too_many_requests');

  const pan = '8600123412341234';
  const fingerprint = cardFingerprint(pan, 'pepper');
  assert.equal(containsPan(fingerprint, pan), false);
  assert.equal(containsPan({ card_number: pan }, pan), true);

  const calls = [];
  const blocked = await enforceLimits(async (args) => {
    calls.push(args.subject);
    return args.subject === 'card-hash' ? { ok: false, reason: 'limit' } : { ok: true };
  }, 'request', { ip: 'ip-hash', card: 'card-hash', session: 'session-hash' });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.error, 'too_many_requests');
  assert.equal(containsPan(calls, pan), false);

  const down = await enforceLimits(async () => ({ ok: false, unavailable: true }), 'verify', { ip: 'ip' });
  assert.equal(down.status, 503);

  const row = consentRow({
    userId: 'user-1', clinicId: 'smile-dent', termsVersion: 'v2-2026-10', autoCharge: true, ip: '1.2.3.4', userAgent: 'test', source: 'google',
  });
  assert.equal(consentRowError(row), '');
  assert.ok(row.consent_at);
  assert.equal(row.auto_charge_consent_at, row.consent_at);
  assert.equal(row.source, 'google');
  assert.equal(consentRowError({ ...row, terms_version: '' }), 'consent_required');

  assert.equal(trialCardDecision({ proof: null, sessionId: 's' }).error, 'card_required');
  assert.equal(trialCardDecision({ proof: { ct: 't', mp: 'm', sid: 'other' }, sessionId: 's' }).error, 'card_required');
  assert.equal(trialCardDecision({ proof: { ct: 't', mp: 'm', sid: 's', mock: true }, sessionId: 's', clickConfigured: true }).error, 'card_required');
  assert.equal(trialCardDecision({ proof: { ct: 't', mp: 'm', sid: 's', mock: true }, sessionId: 's', clickConfigured: false }).ok, true);

  const missing = concealLoginBlock(clinicSignInBlock(null));
  assert.deepEqual(missing, [401, { ok: false, error: 'invalid_credentials' }]);
  const expired = concealLoginBlock(clinicSignInBlock({ status: 'Active', expires_at: '2000-01-01' }));
  assert.equal(expired[0], 402);
  assert.equal(expired[1].error, 'subscription_expired');
  assert.equal(cardActor({ signup: null, owner: { userId: 'u', role: 'doctor' } }), null);
  assert.equal(cardActor({ signup: null, owner: { userId: 'u', role: 'admin' } }).kind, 'owner');
  assert.equal(cardActor({ signup: { id: 's', expired: false, consumed: true }, owner: null }), null);
  assert.equal(cardActor({ signup: { id: 's', expired: false, consumed: true }, owner: null, allowConsumed: true }).kind, 'signup');
});

test('SIGNUP_V3 registration starts a cardless 14-day Pro trial and keeps the password hash', async () => {
  assert.equal(signupV3Enabled({}), false);
  assert.equal(signupV3Enabled({ SIGNUP_V3: '1' }), true);
  assert.deepEqual(PLAN_PRICES_UZS, { basic: 99000, pro: 189000, premium: 349000 });

  const db = memoryDb();
  const plain = 'smile-dent-1';
  const opened = await createSignupSession(db, {
    role: 'owner',
    clinic_name: 'Smile Dent',
    name: 'Dilshod Karimov',
    username: 'dilshod.k',
    phone: '+998901234567',
    city: 'Samarqand',
    password: plain,
    plan: 'pro',
    terms_version: 'v2-2026-10',
    consent: true,
    auto_charge_consent: true,
  }, { ip: '10.0.0.8', userAgent: 'jest' });
  assert.equal(opened[0], 200);
  assert.equal(JSON.stringify(opened[1]).includes(plain), false);
  assert.notEqual(db.tables.signup_sessions[0].password_hash, plain);
  assert.equal(db.tables.signup_sessions[0].password_hash.startsWith('$2'), true);

  const weak = await createSignupSession(db, {
    role: 'owner', clinic_name: 'Smile Dent', name: 'Dilshod Karimov', username: 'dilshod.k',
    phone: '+998901234567', password: 'abcdefgh', plan: 'pro', terms_version: 'v2-2026-10',
    consent: true, auto_charge_consent: true,
  });
  assert.equal(weak[1].error, 'weak_password');

  const duplicatePhone = await createSignupSession(memoryDb({
    users: [{ id: 'user-old', clinic_id: 'old-clinic', username: 'old.owner', phone: '+998901234567' }],
  }), {
    role: 'owner', clinic_name: 'Smile Dent', name: 'Dilshod Karimov', username: 'dilshod.k',
    phone: '+998901234567', password: 'smile-dent-1', plan: 'pro', terms_version: 'v2-2026-10',
    consent: true,
  });
  assert.equal(duplicatePhone[0], 409);
  assert.equal(duplicatePhone[1].error, 'phone_taken');

  const created = await registerV3(db, { signup_token: opened[1].signup_token }, { ip: '10.0.0.8', userAgent: 'jest' });
  assert.equal(created[0], 200);
  assert.equal(created[1].clinic_id, 'smile-dent');
  assert.equal(JSON.stringify(created[1]).includes(plain), false);
  assert.equal(JSON.stringify(created[1]).includes('password_hash'), false);
  const user = db.tables.users[0];
  assert.equal(user.phone, '+998901234567');
  assert.equal(user.city, 'Samarqand');
  assert.equal(user.password, db.tables.signup_sessions[0].password_hash);
  assert.equal(db.tables.legal_consents.length, 1);
  assert.equal(db.tables.legal_consents[0].terms_version, 'v2-2026-10');
  assert.equal(db.tables.legal_consents[0].auto_charge_consent_at, null);
  assert.equal(db.tables.legal_consents[0].source, 'register');
  assert.equal(db.tables.clinics[0].plan, 'pro');
  assert.equal(db.tables.clinics[0].status, 'Active');
  assert.equal(db.tables.clinics[0].expires_at, trialEndDate(new Date()));
  assert.match(db.tables.clinics[0].logo, /"subscription_status":"trialing"/);
  assert.match(db.tables.clinics[0].logo, /"tariff":"pro"/);
});

test('a normalized collision retries with -2 and does not reuse another clinic username globally', async () => {
  const db = memoryDb({
    clinics: [{ id: 'smile_dent', name: 'Old' }],
    users: [{ id: 'user-old', clinic_id: 'smile_dent', username: 'dilshod.k' }],
  });
  const opened = await createSignupSession(db, {
    role: 'owner', clinic_name: 'Smile Dent', name: 'Dilshod Karimov', username: 'dilshod.k',
    phone: '+998901112233', city: 'Buxoro', password: 'secret12', plan: 'premium',
    terms_version: 'v2-2026-10', consent: true,
  });
  const created = await registerV3(db, { signup_token: opened[1].signup_token });
  assert.equal(created[1].clinic_id, 'smile-dent-2');
  assert.equal(db.tables.users.filter((row) => row.username === 'dilshod.k').length, 2);
  assert.equal(db.tables.clinics.find((row) => row.id === 'smile_dent').name, 'Old');
});

test('the new migrations stay files only and do not rewrite existing clinic ids', () => {
  const sessions = fs.readFileSync(path.join(root, 'supabase/migrations/20261208100000_signup_v3_sessions_limits.sql'), 'utf8');
  const users = fs.readFileSync(path.join(root, 'supabase/migrations/20261208100100_users_city_username_unique.sql'), 'utf8');
  const clinics = fs.readFileSync(path.join(root, 'supabase/migrations/20261208100200_clinics_normalized_id.sql'), 'utf8');
  assert.match(sessions, /legal_consents/);
  assert.match(sessions, /password_hash/);
  assert.match(sessions, /auto_charge_consent_at/);
  assert.match(sessions, /consume_rate_limit/);
  assert.match(sessions, /FOR UPDATE/);
  assert.match(sessions, /REVOKE ALL ON TABLE public.signup_sessions FROM PUBLIC, anon, authenticated/);
  assert.match(users, /lower\(username\)/);
  assert.match(users, /ADD COLUMN IF NOT EXISTS city/);
  assert.match(clinics, /clinics_id_norm_uidx/);
  assert.match(clinics, /clinic_id_immutable/);
  assert.doesNotMatch(clinics, /UPDATE public\.clinics/i);
  assert.match(fs.readFileSync(path.join(root, 'api/_lib/crmSession.js'), 'utf8'), /auth\.myclinic\.app/);
  assert.match(fs.readFileSync(path.join(root, 'api/_lib/crmSession.js'), 'utf8'), /myclinic-crm:/);
  assert.match(fs.readFileSync(path.join(root, 'mobile/app.json'), 'utf8'), /app\.myclinic\.crm/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'src/pages/Register.jsx'), 'utf8'), /public-clinic/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'mobile/src/api/authApi.ts'), 'utf8'), /public-clinic/);
  assert.match(fs.readFileSync(path.join(root, 'api/cron/charge-trials.js'), 'utf8'), /isTrialChargeDue/);
  assert.match(fs.readFileSync(path.join(root, 'supabase/MIGRATION_HISTORY_REPAIR.md'), 'utf8'), /do not run it against production/i);
});
