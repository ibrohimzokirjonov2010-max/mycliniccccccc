import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loginPathFor } from './authSession.js';
import { endClinicSession, isSessionKey, logoutTarget } from './logoutSession.js';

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

test('a doctor dashboard logout used to bounce back through ?next=', () => {
  assert.equal(loginPathFor('/doctor/dashboard', ''), '/login?next=%2Fdoctor%2Fdashboard');
  assert.equal(logoutTarget(), '/login');
});

test('logout clears myclinic-crm and sb keys, waits for sign-out, then replaces history', async () => {
  const local = memoryStore({
    'myclinic-crm-auth': '{"access_token":"live"}',
    'myclinic-crm-auth-code-verifier': 'verifier',
    'sb-project-auth-token': 'legacy',
    user_data: '{"id":"doc"}',
    user_role: 'doctor',
    clinic_plan: 'premium',
    is_authenticated: 'true',
    crm_remember: '1',
    'mock_db_demo_Patient': 'keep',
  });
  const session = memoryStore({ 'myclinic-crm-auth': '{"access_token":"live"}' });
  const order = [];
  let restored = false;
  const target = await endClinicSession({
    localStore: local,
    sessionStore: session,
    signOut: async () => {
      order.push('signOut');
      local.setItem('myclinic-crm-auth', '{"access_token":"restored"}');
      restored = true;
    },
    replace: (url) => { order.push(url); },
  });
  assert.equal(restored, true);
  assert.deepEqual(order, ['signOut', '/login']);
  assert.equal(target, '/login');
  assert.equal(local.getItem('myclinic-crm-auth'), null);
  assert.equal(local.getItem('myclinic-crm-auth-code-verifier'), null);
  assert.equal(local.getItem('sb-project-auth-token'), null);
  assert.equal(local.getItem('user_data'), null);
  assert.equal(local.getItem('user_role'), null);
  assert.equal(local.getItem('is_authenticated'), null);
  assert.equal(session.getItem('myclinic-crm-auth'), null);
  assert.equal(local.getItem('mock_db_demo_Patient'), 'keep');
  assert.equal(isSessionKey('myclinic-crm-auth'), true);
  assert.equal(isSessionKey('notes'), false);
});

test('a hung sign-out still clears storage and opens /login', async () => {
  const local = memoryStore({ 'myclinic-crm-auth': '{"access_token":"live"}', is_authenticated: 'true' });
  const session = memoryStore({ 'myclinic-crm-auth': '{"access_token":"live"}' });
  let blocked = false;
  const order = [];
  const target = await endClinicSession({
    localStore: local,
    sessionStore: session,
    blockPersist: () => { blocked = true; order.push('block'); },
    signOut: () => new Promise(() => {}),
    signOutTimeoutMs: 20,
    replace: (url) => { order.push(url); },
  });
  assert.equal(blocked, true);
  assert.equal(target, '/login');
  assert.deepEqual(order, ['block', '/login']);
  assert.equal(local.getItem('myclinic-crm-auth'), null);
  assert.equal(local.getItem('is_authenticated'), null);
  assert.equal(session.getItem('myclinic-crm-auth'), null);
});

test('the profile logout uses replace /login and does not keep ?next=', () => {
  const source = readFileSync(new URL('./AuthContext.jsx', import.meta.url), 'utf8');
  const from = source.indexOf('const logout');
  const logout = source.slice(from, source.indexOf('useEffect(() =>', from));
  assert.match(logout, /endClinicSession/);
  assert.equal(logout.includes('loginPathFor'), false);
  assert.equal(logout.includes('location.href'), false);
});
