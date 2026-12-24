import assert from 'node:assert/strict';
import test from 'node:test';
import { GOOGLE_NONCE_KEY } from './googleStart.js';
import {
  GOOGLE_ROLE_FIRST,
  GOOGLE_UNAVAILABLE,
  createGoogleNonce,
  deliverGoogleCredential,
  ensureGoogleNonce,
  googleButtonClickPlan,
  googleGsiSnapshot,
  gsiButtonLooksReady,
  gsiIframeSize,
  initializeGoogleIdentity,
  readStoredGoogleNonce,
  resetGoogleGsiForTests,
  setGoogleCredentialHandler,
  setGoogleIntent,
} from './googleGsi.js';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
    setItem(key, value) { data[key] = String(value); },
    removeItem(key) { delete data[key]; },
    snapshot() { return { ...data }; },
  };
}

function fakeGoogle() {
  const calls = [];
  return {
    calls,
    accounts: {
      id: {
        initialize(config) { calls.push(config); },
      },
    },
  };
}

test('Uzbek copy asks for a role first and explains a Google connection failure', () => {
  assert.equal(GOOGLE_ROLE_FIRST, 'Avval rolingizni tanlang');
  assert.match(GOOGLE_UNAVAILABLE, /Google orqali ulanib bo‘lmadi/);
  assert.match(GOOGLE_UNAVAILABLE, /telefon\/parol bilan davom eting/);
});

test('nonce helpers reuse an active nonce and only replace it when asked', () => {
  const storage = memoryStorage();
  const first = ensureGoogleNonce(storage, {
    cryptoObj: { getRandomValues(bytes) { bytes.fill(1); return bytes; } },
  });
  assert.equal(first.length, 32);
  assert.equal(readStoredGoogleNonce(storage), first);
  const reused = ensureGoogleNonce(storage, {
    cryptoObj: { getRandomValues(bytes) { bytes.fill(2); return bytes; } },
  });
  assert.equal(reused, first);
  const replaced = ensureGoogleNonce(storage, {
    replace: true,
    cryptoObj: { getRandomValues(bytes) { bytes.fill(3); return bytes; } },
  });
  assert.notEqual(replaced, first);
  assert.equal(storage.snapshot()[GOOGLE_NONCE_KEY], replaced);
  assert.equal(createGoogleNonce({ getRandomValues(bytes) { bytes[0] = 255; return bytes; } }).startsWith('ff'), true);
});

test('GIS initialize runs once per client and nonce, and remounts keep the latest callback', () => {
  resetGoogleGsiForTests();
  const google = fakeGoogle();
  const seen = [];
  setGoogleIntent('login');
  setGoogleCredentialHandler((response, meta) => seen.push({ response, meta, from: 'first' }));
  assert.equal(initializeGoogleIdentity({ google, clientId: 'client-1', nonce: 'nonce-a' }), true);
  assert.equal(google.calls.length, 1);
  assert.equal(initializeGoogleIdentity({ google, clientId: 'client-1', nonce: 'nonce-a' }), true);
  assert.equal(google.calls.length, 1);
  assert.equal(googleGsiSnapshot().initializeCount, 1);

  setGoogleCredentialHandler((response, meta) => seen.push({ response, meta, from: 'second' }));
  setGoogleIntent('signup-owner');
  google.calls[0].callback({ credential: 'tok-1' });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].from, 'second');
  assert.equal(seen[0].meta.nonce, 'nonce-a');
  assert.equal(seen[0].meta.intent, 'signup-owner');

  assert.equal(initializeGoogleIdentity({ google, clientId: 'client-1', nonce: 'nonce-b' }), true);
  assert.equal(google.calls.length, 2);
  assert.equal(googleGsiSnapshot().nonce, 'nonce-b');
  resetGoogleGsiForTests();
});

test('a missing GIS iframe or a 0×0 iframe is not treated as ready', () => {
  assert.deepEqual(gsiIframeSize(null), { width: 0, height: 0 });
  assert.equal(gsiButtonLooksReady({ querySelector: () => null }), false);
  assert.equal(gsiButtonLooksReady({
    querySelector: () => ({ offsetWidth: 0, offsetHeight: 0, clientWidth: 0, clientHeight: 0 }),
  }), false);
  assert.equal(gsiButtonLooksReady({
    querySelector: () => ({ offsetWidth: 320, offsetHeight: 40 }),
  }), true);
});

test('Google clicks never go silent: role prompt, redirect fallback, or ignore while busy', () => {
  assert.deepEqual(googleButtonClickPlan({ disabled: true, needsRole: true }), { action: 'ignore' });
  assert.deepEqual(googleButtonClickPlan({ needsRole: true, gsiStatus: 'ready' }), { action: 'need-role' });
  assert.deepEqual(googleButtonClickPlan({ sameWindow: true, gsiStatus: 'loading' }), { action: 'redirect' });
  assert.deepEqual(googleButtonClickPlan({ gsiStatus: 'failed' }), { action: 'redirect' });
  assert.deepEqual(googleButtonClickPlan({ gsiStatus: 'loading' }), { action: 'redirect' });
  assert.deepEqual(googleButtonClickPlan({ gsiStatus: 'ready' }), { action: 'fallback-redirect' });
});

test('credential delivery uses the initialized nonce even after the button remounts', () => {
  resetGoogleGsiForTests();
  const google = fakeGoogle();
  const received = [];
  initializeGoogleIdentity({ google, clientId: 'client-1', nonce: 'nonce-live' });
  setGoogleCredentialHandler((response, meta) => received.push({ credential: response.credential, nonce: meta.nonce }));
  deliverGoogleCredential({ credential: 'abc' });
  assert.deepEqual(received, [{ credential: 'abc', nonce: 'nonce-live' }]);
  resetGoogleGsiForTests();
});
