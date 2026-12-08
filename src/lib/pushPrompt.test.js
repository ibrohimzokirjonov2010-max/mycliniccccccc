import assert from 'node:assert/strict';
import test from 'node:test';
import { isAuthRoute, shouldShowPushPrompt } from './pushPrompt.js';

test('the push prompt stays off auth routes and the first dashboard', () => {
  assert.equal(isAuthRoute('/login'), true);
  assert.equal(isAuthRoute('/admin/dashboard'), false);
  const base = { isAuthenticated: true, pathname: '/admin/dashboard', permission: 'default' };
  assert.equal(shouldShowPushPrompt({ ...base, sessions: 1, hasAction: false }), false);
  assert.equal(shouldShowPushPrompt({ ...base, sessions: 3, hasAction: false }), true);
  assert.equal(shouldShowPushPrompt({ ...base, sessions: 1, hasAction: true }), true);
  assert.equal(shouldShowPushPrompt({ ...base, sessions: 3, dismissed: true }), false);
  assert.equal(shouldShowPushPrompt({ ...base, pathname: '/login', sessions: 5 }), false);
  assert.equal(shouldShowPushPrompt(base), true);
});
