import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { register } from '../../api/auth.js';
import { googleFinish } from '../../api/_lib/googleAuth.js';
import { signGoogleProof } from '../../api/_lib/googleProof.js';
import { registerV3 } from '../../api/_lib/registerV3.js';
import {
  formatSalesAlertMessage,
  formatTashkentTimestamp,
  sendSalesAlert,
} from '../../api/_lib/salesAlert.js';
import { createSignupSession } from '../../api/_lib/signupSession.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TOKEN = '123456:TEST-SALES-TOKEN';
const CHAT = '-1001234567890';

function productionEnv(extra = {}) {
  return {
    VERCEL_ENV: 'production',
    SALES_TELEGRAM_BOT_TOKEN: TOKEN,
    SALES_TELEGRAM_CHAT_ID: CHAT,
    ...extra,
  };
}

function jsonResponse(status, body = { ok: true }) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function captureFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    if (handler) return handler(url, init, calls);
    return jsonResponse(200);
  };
  return { calls, fetchImpl };
}

function telegramCalls(calls) {
  return calls.filter((call) => call.url.includes('api.telegram.org'));
}

function withEnv(values, fn) {
  const previous = {};
  for (const [key, value] of Object.entries(values)) {
    previous[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    });
}

function withFetch(fetchImpl, fn) {
  const previous = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      globalThis.fetch = previous;
    });
}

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
    const rows = tables[name] || (tables[name] = []);
    const state = { op: 'select', filters: [], payload: null, single: false, like: null };
    const matches = (row) => state.filters.every(([op, key, value]) => {
      if (op === 'eq') return row[key] === value;
      if (op === 'ilike') {
        const left = String(row[key] || '').toLowerCase().replace(/[-_]/g, '_');
        const right = String(value || '').toLowerCase().replace(/[%\\]/g, '').replace(/[-_]/g, '_');
        return left === right || String(row[key] || '').toLowerCase() === String(value || '').toLowerCase();
      }
      return true;
    });
    const exec = () => {
      if (state.op === 'insert') {
        const row = { ...state.payload };
        if (name === 'clinics' && rows.some((item) => norm(item.id) === norm(row.id))) {
          return { data: null, error: { code: '23505' } };
        }
        rows.push(row);
        return { data: row, error: null };
      }
      if (state.op === 'update') {
        const found = rows.filter(matches);
        found.forEach((row) => Object.assign(row, state.payload));
        return { data: found, error: seed.updateError || null };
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
      update(payload) { state.op = 'update'; state.payload = payload; return api; },
      delete() { state.op = 'delete'; return api; },
      eq(key, value) { state.filters.push(['eq', key, value]); return api; },
      ilike(key, value) { state.filters.push(['ilike', key, value]); return api; },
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
      if (fn === 'crm_google_identity_link') {
        if (seed.linkError) return { error: seed.linkError };
        return { error: null };
      }
      return { data: null, error: { message: 'missing rpc' } };
    },
  };
}

test('sales alert is a no-op outside production and when Telegram env is missing', async () => {
  const preview = captureFetch();
  const skipped = await sendSalesAlert({ clinicName: 'Smile' }, {
    env: { VERCEL_ENV: 'preview', SALES_TELEGRAM_BOT_TOKEN: TOKEN, SALES_TELEGRAM_CHAT_ID: CHAT },
    fetch: preview.fetchImpl,
  });
  assert.deepEqual(skipped, { sent: false, reason: 'not_production' });
  assert.equal(preview.calls.length, 0);

  const missing = captureFetch();
  const unconfigured = await sendSalesAlert({ clinicName: 'Smile' }, {
    env: { VERCEL_ENV: 'production' },
    fetch: missing.fetchImpl,
  });
  assert.deepEqual(unconfigured, { sent: false, reason: 'unconfigured' });
  assert.equal(missing.calls.length, 0);
});

test('sales alert posts an escaped Uzbek Telegram payload in Asia/Tashkent time', async () => {
  const now = new Date('2026-12-20T10:52:00.000Z');
  const { calls, fetchImpl } = captureFetch();
  const result = await sendSalesAlert({
    clinicName: 'Smile <Dent> & Co',
    ownerName: 'Ali "Vali"',
    phone: '+998901112233',
    city: 'Toshkent',
    source: 'web',
    trialEnd: '2027-01-03',
    clinicId: 'smile-dent',
    registeredAt: now,
  }, { env: productionEnv(), fetch: fetchImpl, now });

  assert.deepEqual(result, { sent: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `https://api.telegram.org/bot${TOKEN}/sendMessage`);
  assert.equal(calls[0].init.method, 'POST');
  const payload = JSON.parse(calls[0].init.body);
  assert.equal(payload.chat_id, CHAT);
  assert.equal(payload.parse_mode, 'HTML');
  assert.match(payload.text, /Yangi klinika ro'yxatdan o'tdi/);
  assert.match(payload.text, /Smile &lt;Dent&gt; &amp; Co/);
  assert.match(payload.text, /Ali &quot;Vali&quot;/);
  assert.match(payload.text, /\+998901112233/);
  assert.match(payload.text, /Toshkent/);
  assert.match(payload.text, /Manba: web/);
  assert.match(payload.text, /2027-01-03 · 14 kunlik Pro sinov/);
  assert.match(payload.text, /smile-dent/);
  assert.match(payload.text, /UTC\+5/);
  assert.equal(payload.text.includes('<Dent>'), false);
  assert.equal(formatTashkentTimestamp(now).includes('15:52:00'), true);
  assert.equal(formatSalesAlertMessage({ clinicName: 'A', source: 'google' }, now).includes('Manba: google'), true);
});

test('sales alert never throws on timeout, network failure, or Telegram 500', async () => {
  const warnings = [];
  const original = console.warn;
  console.warn = (...args) => { warnings.push(args.map(String).join(' ')); };
  try {
    const timeout = await sendSalesAlert({ clinicName: 'Smile' }, {
      env: productionEnv(),
      timeoutMs: 20,
      fetch: (_url, init) => new Promise((_, reject) => {
        init.signal.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      }),
    });
    assert.equal(timeout.sent, false);
    assert.equal(timeout.reason, 'timeout');

    const network = await sendSalesAlert({ clinicName: 'Smile' }, {
      env: productionEnv(),
      fetch: async () => { throw new Error(`connect failed ${TOKEN}`); },
    });
    assert.equal(network.sent, false);

    const failed = await sendSalesAlert({ clinicName: 'Smile' }, {
      env: productionEnv(),
      fetch: async () => jsonResponse(500, { ok: false }),
    });
    assert.equal(failed.sent, false);
    assert.equal(warnings.some((line) => line.includes(TOKEN)), false);
  } finally {
    console.warn = original;
  }
});

test('registerV3 sends one web alert after clinic, user, and consent succeed', async () => {
  const db = memoryDb();
  const opened = await createSignupSession(db, {
    role: 'owner',
    clinic_name: 'Smile Dent',
    name: 'Dilshod Karimov',
    username: 'dilshod.k',
    phone: '+998901234567',
    city: 'Samarqand',
    password: 'smile-dent-1',
    plan: 'pro',
    terms_version: 'v2-2026-10',
    consent: true,
  });
  const { calls, fetchImpl } = captureFetch();
  await withEnv({
    VERCEL_ENV: 'production',
    SALES_TELEGRAM_BOT_TOKEN: TOKEN,
    SALES_TELEGRAM_CHAT_ID: CHAT,
    SIGNUP_V3: '1',
  }, () => withFetch(fetchImpl, async () => {
    const created = await registerV3(db, { signup_token: opened[1].signup_token }, { ip: '10.0.0.8' });
    assert.equal(created[0], 200);
    assert.equal(db.tables.clinics.length, 1);
    assert.equal(db.tables.users.length, 1);
    assert.equal(db.tables.legal_consents.length, 1);
  }));
  const alerts = telegramCalls(calls);
  assert.equal(alerts.length, 1);
  const payload = JSON.parse(alerts[0].init.body);
  assert.match(payload.text, /Smile Dent/);
  assert.match(payload.text, /Dilshod Karimov/);
  assert.match(payload.text, /Samarqand/);
  assert.match(payload.text, /Manba: web/);
});

test('registerV3 does not alert Google signups and still succeeds if Telegram is down', async () => {
  const db = memoryDb();
  const opened = await createSignupSession(db, {
    role: 'owner',
    clinic_name: 'Google Dent',
    name: 'Malika',
    username: 'malika.g',
    phone: '+998901110000',
    city: 'Buxoro',
    password: 'google-dent-1',
    plan: 'pro',
    terms_version: 'v2-2026-10',
    consent: true,
    external_sub: 'sub-google',
  });
  const googleFetch = captureFetch();
  await withEnv({
    VERCEL_ENV: 'production',
    SALES_TELEGRAM_BOT_TOKEN: TOKEN,
    SALES_TELEGRAM_CHAT_ID: CHAT,
  }, () => withFetch(googleFetch.fetchImpl, async () => {
    const created = await registerV3(db, { signup_token: opened[1].signup_token }, { source: 'google' });
    assert.equal(created[0], 200);
  }));
  assert.equal(telegramCalls(googleFetch.calls).length, 0);

  const dbDown = memoryDb();
  const openedDown = await createSignupSession(dbDown, {
    role: 'owner',
    clinic_name: 'Fail Dent',
    name: 'Ali',
    username: 'ali.fail',
    phone: '+998901110001',
    password: 'fail-dent-1',
    plan: 'pro',
    terms_version: 'v2-2026-10',
    consent: true,
  });
  await withEnv({
    VERCEL_ENV: 'production',
    SALES_TELEGRAM_BOT_TOKEN: TOKEN,
    SALES_TELEGRAM_CHAT_ID: CHAT,
  }, () => withFetch(async () => { throw new Error('telegram down'); }, async () => {
    const created = await registerV3(dbDown, { signup_token: openedDown[1].signup_token });
    assert.equal(created[0], 200);
    assert.equal(dbDown.tables.clinics.length, 1);
  }));
});

test('legacy register alerts after success and skips Google-sourced calls', async () => {
  const db = memoryDb();
  const { calls, fetchImpl } = captureFetch();
  await withEnv({
    VERCEL_ENV: 'production',
    SALES_TELEGRAM_BOT_TOKEN: TOKEN,
    SALES_TELEGRAM_CHAT_ID: CHAT,
    SIGNUP_V3: '',
  }, () => withFetch(fetchImpl, async () => {
    const created = await register(db, {
      clinic: { id: 'legacy-dent', name: 'Legacy Dent', plan: 'pro' },
      admin: { username: 'legacy.owner', password: 'legacy-pass', name: 'Nodira' },
    });
    assert.equal(created[0], 200);
    const google = await register(db, {
      clinic: { id: 'google-legacy', name: 'Google Legacy', plan: 'pro' },
      admin: { username: 'google.legacy', password: 'legacy-pass', name: 'Malika' },
    }, { source: 'google' });
    assert.equal(google[0], 200);
  }));
  const alerts = telegramCalls(calls);
  assert.equal(alerts.length, 1);
  assert.match(JSON.parse(alerts[0].init.body).text, /Legacy Dent/);
  assert.match(JSON.parse(alerts[0].init.body).text, /Manba: web/);
});

function googleDb(seed = {}) {
  const db = memoryDb(seed);
  return db;
}

test('Google signup sends exactly one alert after finishLinked and none on rollback', async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'secret';
  const proof = signGoogleProof('secret', { sub: 'sub-1', email: 'owner@gmail.com', name: 'Malika' });
  const successDb = googleDb();
  const successFetch = captureFetch();
  await withEnv({
    VERCEL_ENV: 'production',
    SALES_TELEGRAM_BOT_TOKEN: TOKEN,
    SALES_TELEGRAM_CHAT_ID: CHAT,
    SIGNUP_V3: '',
    SUPABASE_SERVICE_ROLE_KEY: 'secret',
  }, () => withFetch(successFetch.fetchImpl, async () => {
    const created = await googleFinish(successDb, {
      proof,
      name: 'Malika',
      phone: '+998 90 123 45 67',
      city: 'Toshkent',
      clinic: { id: 'grand-dental', name: 'Grand Dental' },
    }, {
      register,
      mint: async () => ({ access_token: 'a', refresh_token: 'b' }),
    });
    assert.equal(created[0], 200);
    assert.equal(successDb.tables.clinics.length, 1);
  }));
  const successAlerts = telegramCalls(successFetch.calls);
  assert.equal(successAlerts.length, 1);
  assert.match(JSON.parse(successAlerts[0].init.body).text, /Manba: google/);
  assert.match(JSON.parse(successAlerts[0].init.body).text, /Grand Dental/);

  const rollbackDb = googleDb({ linkError: { code: '23505' } });
  const rollbackFetch = captureFetch();
  await withEnv({
    VERCEL_ENV: 'production',
    SALES_TELEGRAM_BOT_TOKEN: TOKEN,
    SALES_TELEGRAM_CHAT_ID: CHAT,
    SIGNUP_V3: '',
    SUPABASE_SERVICE_ROLE_KEY: 'secret',
  }, () => withFetch(rollbackFetch.fetchImpl, async () => {
    const rolled = await googleFinish(rollbackDb, {
      proof,
      name: 'Malika',
      phone: '+998 90 123 45 67',
      clinic: { id: 'rollback-dental', name: 'Rollback Dental' },
    }, {
      register,
      mint: async () => ({ access_token: 'a', refresh_token: 'b' }),
    });
    assert.notEqual(rolled[0], 200);
    assert.equal(rollbackDb.tables.clinics.length, 0);
    assert.equal(rollbackDb.tables.users.length, 0);
  }));
  assert.equal(telegramCalls(rollbackFetch.calls).length, 0);
});

test('SIGNUP_V3 Google signup still sends exactly one alert after linking', async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'secret';
  const proof = signGoogleProof('secret', { sub: 'sub-v3', email: 'v3@gmail.com', name: 'Malika' });
  const db = googleDb();
  const { calls, fetchImpl } = captureFetch();
  await withEnv({
    VERCEL_ENV: 'production',
    SALES_TELEGRAM_BOT_TOKEN: TOKEN,
    SALES_TELEGRAM_CHAT_ID: CHAT,
    SIGNUP_V3: '1',
    SUPABASE_SERVICE_ROLE_KEY: 'secret',
  }, () => withFetch(fetchImpl, async () => {
    const created = await googleFinish(db, {
      proof,
      name: 'Malika',
      phone: '+998 90 123 45 67',
      city: 'Toshkent sh.',
      consent: true,
      terms_version: 'v2-2026-10',
      clinic: { name: 'V3 Dental' },
    }, {
      register,
      mint: async () => ({ access_token: 'a', refresh_token: 'b' }),
    });
    assert.equal(created[0], 200);
    assert.equal(db.tables.clinics.length, 1);
    assert.equal(db.tables.legal_consents.length, 1);
  }));
  const alerts = telegramCalls(calls);
  assert.equal(alerts.length, 1);
  assert.match(JSON.parse(alerts[0].init.body).text, /Manba: google/);
  assert.match(JSON.parse(alerts[0].init.body).text, /V3 Dental/);
});

test('admin create-clinic and demo requests stay outside sales alerts, and Hobby still has 12 functions', () => {
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'api/admin.js'), 'utf8'), /sendSalesAlert/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'landing/app/api/demo/route.ts'), 'utf8'), /sendSalesAlert/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'landing/lib/tenants.ts'), 'utf8'), /sendSalesAlert/);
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
  assert.equal(fs.existsSync(path.join(root, 'api/salesAlert.js')), false);
});
