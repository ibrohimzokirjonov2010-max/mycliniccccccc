import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeLoginFields } from './loginForm.js';
import { isAuthRoute, shouldShowPushPrompt } from './pushPrompt.js';

test('a role-tab re-render keeps a browser-filled clinic id and does not wipe a typed one', () => {
  const empty = { clinicId: '', username: '', password: '', rememberMe: false };
  const kept = mergeLoginFields(empty, { clinicId: 'smile-dent', username: 'doc', password: 'secret12' });
  assert.equal(kept.clinicId, 'smile-dent');
  assert.equal(kept.username, 'doc');
  assert.equal(kept.password, 'secret12');
  assert.equal(kept.rememberMe, false);

  const typed = mergeLoginFields(
    { clinicId: 'ava-dent', username: 'doc', password: 'secret12', rememberMe: true },
    { clinicId: '', username: '', password: '' },
  );
  assert.equal(typed.clinicId, 'ava-dent');
  assert.equal(typed.password, 'secret12');
  assert.equal(typed.rememberMe, true);
});

test('the push prompt stays off login, register, reset, and signed-out screens', () => {
  assert.equal(isAuthRoute('/login'), true);
  assert.equal(isAuthRoute('/register'), true);
  assert.equal(isAuthRoute('/reset'), true);
  assert.equal(isAuthRoute('/forgot'), true);
  assert.equal(isAuthRoute('/signup'), true);
  assert.equal(isAuthRoute('/admin/dashboard'), false);

  const signedOut = { isAuthenticated: false, pathname: '/login', permission: 'default' };
  assert.equal(shouldShowPushPrompt(signedOut), false);
  assert.equal(shouldShowPushPrompt({ ...signedOut, pathname: '/register' }), false);
  assert.equal(shouldShowPushPrompt({ ...signedOut, pathname: '/reset' }), false);
  assert.equal(shouldShowPushPrompt({ isAuthenticated: true, pathname: '/login', permission: 'default' }), false);
  assert.equal(shouldShowPushPrompt({ isAuthenticated: true, pathname: '/register', permission: 'default' }), false);
  assert.equal(shouldShowPushPrompt({ isAuthenticated: true, pathname: '/admin/dashboard', permission: 'default' }), true);
  assert.equal(shouldShowPushPrompt({ isAuthenticated: true, pathname: '/admin/dashboard', permission: 'granted' }), false);
});
