import assert from 'node:assert/strict';
import test from 'node:test';
import { canonicalAppPath, loginPathFor, pathAfterLogin, shouldAbandonSession } from './authSession.js';

test('a role-prefixed patient deep link opens the patient card', () => {
  assert.equal(canonicalAppPath('/admin/patient-wsbjrnl73'), '/patients/patient-wsbjrnl73');
  assert.equal(canonicalAppPath('/doctor/patient-wsbjrnl73'), '/patients/patient-wsbjrnl73');
  assert.equal(canonicalAppPath('/admin/patients/patient-wsbjrnl73?tab=tarix'), '/patients/patient-wsbjrnl73?tab=tarix');
  assert.equal(canonicalAppPath('/admin/dashboard'), '/admin/dashboard');
  assert.equal(canonicalAppPath('/patients/patient-wsbjrnl73'), '/patients/patient-wsbjrnl73');
});

test('login returns to the deep link for owner and doctor', () => {
  assert.equal(
    pathAfterLogin('/admin/patient-wsbjrnl73', '', 'admin'),
    '/patients/patient-wsbjrnl73',
  );
  assert.equal(
    pathAfterLogin('/login', '?next=' + encodeURIComponent('/doctor/patient-wsbjrnl73'), 'doctor'),
    '/patients/patient-wsbjrnl73',
  );
  assert.equal(pathAfterLogin('/login', '', 'doctor'), '/doctor/dashboard');
  assert.equal(pathAfterLogin('/login', '', 'admin'), '/admin/dashboard');
  assert.equal(loginPathFor('/admin/patient-wsbjrnl73', ''), '/login?next=' + encodeURIComponent('/patients/patient-wsbjrnl73'));
  assert.equal(loginPathFor('/login', ''), '/login');
});

test('a non-401 error does not sign the owner out', () => {
  assert.equal(shouldAbandonSession({ status: 401 }), true);
  assert.equal(shouldAbandonSession({ code: 'PGRST301', message: 'JWT expired' }), true);
  assert.equal(shouldAbandonSession({ status: 403, message: 'permission denied' }), false);
  assert.equal(shouldAbandonSession({ status: 500, message: 'database error' }), false);
  assert.equal(shouldAbandonSession({ status: 0, message: 'Failed to fetch' }), false);
  assert.equal(shouldAbandonSession({ code: '42703', message: 'column does not exist' }), false);
});