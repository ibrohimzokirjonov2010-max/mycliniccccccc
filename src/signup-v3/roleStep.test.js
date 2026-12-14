import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { signupRoleControls } from './roleStep.js';

test('selecting a role enables Davom etish and Google', () => {
  assert.deepEqual(signupRoleControls('', false), {
    ownerSelected: false,
    staffSelected: false,
    continueDisabled: true,
    googleDisabled: true,
  });
  const owner = signupRoleControls('owner', false);
  assert.equal(owner.ownerSelected, true);
  assert.equal(owner.staffSelected, false);
  assert.equal(owner.continueDisabled, false);
  assert.equal(owner.googleDisabled, false);
  const staff = signupRoleControls('staff', false);
  assert.equal(staff.staffSelected, true);
  assert.equal(staff.continueDisabled, false);
  assert.equal(staff.googleDisabled, false);
  assert.equal(signupRoleControls('owner', true).continueDisabled, false);
  assert.equal(signupRoleControls('owner', true).googleDisabled, true);
});

test('SignupV3Flow stores the role and RoleScreen reflects it', () => {
  const flow = readFileSync(new URL('./SignupV3Flow.jsx', import.meta.url), 'utf8');
  const screen = readFileSync(new URL('./screens.jsx', import.meta.url), 'utf8');
  const roleBlock = flow.slice(flow.indexOf("screen === 'role'"), flow.indexOf("screen === 'owner'"));
  assert.match(roleBlock, /const roleControls = signupRoleControls\(role, loginBusy\)/);
  assert.match(roleBlock, /onRole=\{\(next\) => \{ setNotice\(''\); setRole\(next\); \}\}/);
  assert.match(roleBlock, /disabled=\{roleControls\.googleDisabled\}/);
  assert.match(screen, /selected=\{role === 'owner'\}/);
  assert.match(screen, /selected=\{role === 'staff'\}/);
  assert.match(screen, /<Primary disabled=\{!role\} onClick=\{onNext\}>/);
  assert.match(screen, /Davom etish/);
});
