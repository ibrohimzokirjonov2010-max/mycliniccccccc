import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildGoogleIdTokenUrl,
  googleIntent,
  googleOutcome,
  googleRedirectUri,
  parseGoogleReturn,
  prefersSameWindowGoogle,
} from './googleStart.js';

test('an installed PWA stays in the same window; a browser tab can use the popup', () => {
  assert.equal(prefersSameWindowGoogle({ displayModeStandalone: true }), true);
  assert.equal(prefersSameWindowGoogle({ navigatorStandalone: true }), true);
  assert.equal(prefersSameWindowGoogle({}), false);
});

test('the Google return is a hash on /login, which a service worker navigation cannot strip', () => {
  assert.equal(googleRedirectUri('https://app-shahobidin-4.vercel.app'), 'https://app-shahobidin-4.vercel.app/login');
  const url = new URL(buildGoogleIdTokenUrl({
    clientId: 'client',
    redirectUri: 'https://app-shahobidin-4.vercel.app/login',
    nonce: 'nonce-1',
    state: 'signup-owner',
  }));
  assert.equal(url.origin, 'https://accounts.google.com');
  assert.equal(url.searchParams.get('response_type'), 'id_token');
  assert.equal(url.searchParams.get('redirect_uri'), 'https://app-shahobidin-4.vercel.app/login');
  assert.equal(url.searchParams.get('nonce'), 'nonce-1');
  assert.equal(url.searchParams.get('state'), 'signup-owner');
  const back = parseGoogleReturn('#id_token=tok&state=signup-owner');
  assert.equal(back.credential, 'tok');
  assert.equal(back.state, 'signup-owner');
  assert.equal(parseGoogleReturn(''), null);
  assert.equal(parseGoogleReturn('#id_token=tok&state=https://evil.example').state, '');
  assert.equal(parseGoogleReturn('#error=access_denied&state=login').error, 'access_denied');
});

test('role gating: staff do not open a clinic, owners and login do', () => {
  assert.equal(googleIntent({ screen: 'login', role: 'staff' }), 'login');
  assert.equal(googleIntent({ screen: 'role', role: 'staff' }), 'signup-staff');
  assert.equal(googleIntent({ screen: 'role', role: 'owner' }), 'signup-owner');
  assert.equal(googleIntent({ screen: 'role', role: '' }), '');
  assert.deepEqual(googleOutcome({ intent: 'signup-staff', linked: false }), { action: 'stay', screen: 'role' });
  assert.deepEqual(googleOutcome({ intent: 'signup-owner', linked: false }), { action: 'owner', screen: 'owner' });
  assert.deepEqual(googleOutcome({ intent: 'login', linked: false }), { action: 'owner', screen: 'owner' });
  assert.deepEqual(googleOutcome({ intent: 'signup-staff', linked: true }), { action: 'login' });
});
