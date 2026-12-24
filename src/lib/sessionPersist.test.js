import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { endClinicSession } from './logoutSession.js';
import {
  AUTH_STORAGE_KEY,
  REMEMBER_FLAG_KEY,
  applyRememberPreference,
  createAuthStorage,
  persistSessionEnabled,
  promoteSessionToPersistentStore,
} from './sessionPersist.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

function memoryStore(initial = {}) {
  const data = { ...initial };
  return {
    get length() { return Object.keys(data).length; },
    key(index) { return Object.keys(data)[index] ?? null; },
    getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
    setItem(key, value) { data[key] = String(value); },
    removeItem(key) { delete data[key]; },
  };
}

function jwtWithClinic(clinicId, exp) {
  const payload = Buffer.from(JSON.stringify({
    exp,
    app_metadata: { crm_user_id: 'user-1', crm_role: 'admin', clinic_id: clinicId },
  })).toString('base64url');
  return `hdr.${payload}.sig`;
}

function sessionRecord(clinicId = 'smile-dent') {
  return JSON.stringify({
    access_token: jwtWithClinic(clinicId, 2_000_000_000),
    refresh_token: 'refresh-1',
    expires_at: 2_000_000_000,
  });
}

test('remember defaults to persist unless the user explicitly opts out', () => {
  assert.equal(persistSessionEnabled(null), true);
  assert.equal(persistSessionEnabled(undefined), true);
  assert.equal(persistSessionEnabled(''), true);
  assert.equal(persistSessionEnabled('1'), true);
  assert.equal(persistSessionEnabled('0'), false);
});

test('a remembered login survives a simulated iPhone PWA restart', () => {
  const local = memoryStore();
  const session = memoryStore();
  applyRememberPreference(local, true);
  const storage = createAuthStorage({
    localStore: local,
    sessionStore: session,
    readRememberFlag: () => local.getItem(REMEMBER_FLAG_KEY),
  });
  storage.setItem(AUTH_STORAGE_KEY, sessionRecord());
  assert.equal(local.getItem(AUTH_STORAGE_KEY), sessionRecord());
  assert.equal(session.getItem(AUTH_STORAGE_KEY), null);

  // Closing the Home Screen PWA drops sessionStorage. localStorage stays.
  const afterClose = memoryStore();
  const restored = createAuthStorage({
    localStore: local,
    sessionStore: afterClose,
    readRememberFlag: () => local.getItem(REMEMBER_FLAG_KEY),
  });
  assert.equal(restored.getItem(AUTH_STORAGE_KEY), sessionRecord());
});

test('an unchecked remember box keeps the session in the tab only', () => {
  const local = memoryStore();
  const session = memoryStore();
  applyRememberPreference(local, false);
  const storage = createAuthStorage({
    localStore: local,
    sessionStore: session,
    readRememberFlag: () => local.getItem(REMEMBER_FLAG_KEY),
  });
  storage.setItem(AUTH_STORAGE_KEY, sessionRecord());
  assert.equal(session.getItem(AUTH_STORAGE_KEY), sessionRecord());
  assert.equal(local.getItem(AUTH_STORAGE_KEY), null);

  const afterClose = memoryStore();
  const restored = createAuthStorage({
    localStore: local,
    sessionStore: afterClose,
    readRememberFlag: () => local.getItem(REMEMBER_FLAG_KEY),
  });
  assert.equal(restored.getItem(AUTH_STORAGE_KEY), null);
});

test('an older tab session is copied into localStorage on the next read', () => {
  const local = memoryStore({ [REMEMBER_FLAG_KEY]: '1' });
  const session = memoryStore({ [AUTH_STORAGE_KEY]: sessionRecord() });
  const storage = createAuthStorage({
    localStore: local,
    sessionStore: session,
    readRememberFlag: () => local.getItem(REMEMBER_FLAG_KEY),
  });
  assert.equal(storage.getItem(AUTH_STORAGE_KEY), sessionRecord());
  assert.equal(local.getItem(AUTH_STORAGE_KEY), sessionRecord());
  assert.equal(session.getItem(AUTH_STORAGE_KEY), null);
  assert.equal(promoteSessionToPersistentStore(local, session), sessionRecord());
});

test('explicit logout still wipes the persisted clinic session', async () => {
  const local = memoryStore({
    [AUTH_STORAGE_KEY]: sessionRecord(),
    [REMEMBER_FLAG_KEY]: '1',
    is_authenticated: 'true',
    user_data: '{"id":"user-1"}',
  });
  const session = memoryStore({ [AUTH_STORAGE_KEY]: sessionRecord() });
  const target = await endClinicSession({
    localStore: local,
    sessionStore: session,
    signOut: async () => {},
    replace: () => {},
  });
  assert.equal(target, '/login');
  assert.equal(local.getItem(AUTH_STORAGE_KEY), null);
  assert.equal(session.getItem(AUTH_STORAGE_KEY), null);
  assert.equal(local.getItem(REMEMBER_FLAG_KEY), null);
  assert.equal(local.getItem('is_authenticated'), null);
});

test('production login, Google, handoff, and storage persist by default', () => {
  const flow = read('../signup-v3/SignupV3Flow.jsx');
  const login = read('../pages/Login.jsx');
  const handoff = read('./landingHandoff.js');
  const client = read('../api/supabaseClient.js');
  const app = read('../App.jsx');
  const auth = read('./AuthContext.jsx');

  assert.match(flow, /remember:\s*true/);
  assert.match(flow, /applyRememberPreference/);
  assert.match(flow, /applyRememberPreference\([^)]*login\.remember/);
  assert.match(login, /rememberMe:\s*true/);
  assert.match(login, /applyRememberPreference/);
  assert.equal(handoff.includes("crm_remember', '0'"), false);
  assert.match(handoff, /applyRememberPreference/);
  assert.match(client, /createAuthStorage/);
  assert.match(client, /persistSessionEnabled|createAuthStorage/);
  assert.match(app, /path="\/login"/);
  assert.match(app, /SignedInAuthRedirect/);
  assert.match(auth, /promoteSessionToPersistentStore|ensureClinicSession/);
});
