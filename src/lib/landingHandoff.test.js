import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  HANDOFF_DISABLED,
  HANDOFF_FAILED,
  clearLandingHandoffHash,
  consumeLandingHandoff,
  dashboardPathForRole,
  parseLandingHandoff,
  redeemLandingHandoff,
} from './landingHandoff.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

function fakeWindow(href) {
  const url = new URL(href);
  const calls = [];
  const win = {
    location: {
      pathname: url.pathname,
      search: url.search,
      hash: url.hash,
    },
    history: {
      replaceState(_state, _title, next) {
        calls.push(next);
        const parsed = new URL(next, url.origin);
        win.location.pathname = parsed.pathname;
        win.location.search = parsed.search;
        win.location.hash = parsed.hash;
      },
    },
    calls,
  };
  return win;
}

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
}

test('parses #handoff= from the landing redirect and ignores other hashes', () => {
  const parsed = parseLandingHandoff('#handoff=tok_123&from=https%3A%2F%2Fshifo-crm-landing.vercel.app');
  assert.equal(parsed.token, 'tok_123');
  assert.equal(parsed.from, 'https://shifo-crm-landing.vercel.app');
  assert.equal(parseLandingHandoff('#id_token=google'), null);
  assert.equal(parseLandingHandoff(''), null);
});

test('clears the handoff hash with history.replaceState before redeeming', async () => {
  const win = fakeWindow('https://app-shahobidin-4.vercel.app/login?next=/admin/dashboard#handoff=tok_123&from=https%3A%2F%2Fshifo-crm-landing.vercel.app');
  const next = clearLandingHandoffHash(win);
  assert.equal(next, '/login?next=/admin/dashboard');
  assert.deepEqual(win.calls, ['/login?next=/admin/dashboard']);
  assert.equal(win.location.hash, '');
});

test('SignupV3Flow /login path redeems action=handoff and stores the clinic session', async () => {
  const win = fakeWindow('https://app-shahobidin-4.vercel.app/login#handoff=tok_abc&from=https%3A%2F%2Fshifo-crm-landing.vercel.app');
  const storage = memoryStorage();
  const calls = [];
  const result = await consumeLandingHandoff(win, {
    landingUrl: 'https://shifo-crm-landing.vercel.app',
    storage,
    crmAuthApi: async (action, opts) => {
      calls.push({ action, body: opts.body, hashAfterClear: win.location.hash, replaced: [...win.calls] });
      return {
        status: 200,
        data: {
          user: { id: 'user-1', username: 'owner', name: 'Owner', role: 'admin', clinic_id: 'clinic-1' },
          session: { access_token: 'a', refresh_token: 'r' },
        },
      };
    },
    applyServerSession: async () => true,
    acceptServerLogin: async () => ({ success: true }),
    loadClinic: async () => ({ id: 'clinic-1', plan: 'pro', subscription_status: 'trialing' }),
    clinicAccessClosed: () => false,
    applyClinicSession: () => 'pro',
    resolveClinicPlan: () => 'pro',
  });

  assert.equal(result.ok, true);
  assert.equal(result.path, '/admin/dashboard');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].action, 'handoff');
  assert.deepEqual(calls[0].body, { token: 'tok_abc' });
  assert.equal(calls[0].hashAfterClear, '');
  assert.deepEqual(calls[0].replaced, ['/login']);
  assert.equal(storage.getItem('is_authenticated'), 'true');
  assert.equal(storage.getItem('clinic_id'), 'clinic-1');
  assert.equal(storage.getItem('user_role'), 'admin');
  assert.equal(storage.getItem('crm_remember'), '1');
  assert.equal(dashboardPathForRole('doctor'), '/doctor/dashboard');
});

test('invalid or expired handoff returns a clean error and does not throw', async () => {
  const failed = await redeemLandingHandoff({
    token: 'bad',
    from: 'https://shifo-crm-landing.vercel.app',
    landingUrl: 'https://shifo-crm-landing.vercel.app',
    crmAuthApi: async () => ({ status: 401, data: { error: 'handoff_rejected' } }),
    applyServerSession: async () => true,
    acceptServerLogin: async () => ({ success: true }),
  });
  assert.equal(failed.ok, false);
  assert.equal(String(failed.error), String(HANDOFF_FAILED));

  const disabled = await redeemLandingHandoff({
    token: 'tok',
    from: 'https://evil.example',
    landingUrl: 'https://shifo-crm-landing.vercel.app',
    crmAuthApi: async () => ({ status: 200, data: {} }),
  });
  assert.equal(disabled.ok, false);
  assert.equal(String(disabled.error), String(HANDOFF_DISABLED));
});

test('production /login SignupV3Flow and legacy Login both consume #handoff=', () => {
  const app = read('../App.jsx');
  const flow = read('../signup-v3/SignupV3Flow.jsx');
  const login = read('../pages/Login.jsx');
  assert.match(app, /path="\/login"/);
  assert.match(app, /<SignupV3Flow initial="splash" \/>/);
  assert.match(flow, /consumeLandingHandoff/);
  assert.match(flow, /parseLandingHandoff/);
  assert.match(flow, /handoffBusy/);
  assert.match(login, /consumeLandingHandoff/);
  assert.match(login, /parseLandingHandoff/);
});
