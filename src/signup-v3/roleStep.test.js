import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { signupRoleControls } from './roleStep.js';

test('selecting a role enables Davom etish and Google', () => {
  assert.deepEqual(signupRoleControls('', false), {
    ownerSelected: false,
    staffSelected: false,
    continueDisabled: true,
    googleDisabled: false,
    googleNeedsRole: true,
  });
  const owner = signupRoleControls('owner', false);
  assert.equal(owner.ownerSelected, true);
  assert.equal(owner.staffSelected, false);
  assert.equal(owner.continueDisabled, false);
  assert.equal(owner.googleDisabled, false);
  assert.equal(owner.googleNeedsRole, false);
  const staff = signupRoleControls('staff', false);
  assert.equal(staff.staffSelected, true);
  assert.equal(staff.continueDisabled, false);
  assert.equal(staff.googleDisabled, false);
  assert.equal(staff.googleNeedsRole, false);
  assert.equal(signupRoleControls('owner', true).continueDisabled, false);
  assert.equal(signupRoleControls('owner', true).googleDisabled, true);
  assert.equal(signupRoleControls('', true).googleDisabled, true);
  assert.equal(signupRoleControls('', true).googleNeedsRole, true);
});

test('SignupV3Flow stores the role and RoleScreen reflects it', () => {
  const flow = readFileSync(new URL('./SignupV3Flow.jsx', import.meta.url), 'utf8');
  const screen = readFileSync(new URL('./screens.jsx', import.meta.url), 'utf8');
  const roleBlock = flow.slice(flow.indexOf("screen === 'role'"), flow.indexOf("screen === 'owner'"));
  assert.match(roleBlock, /const roleControls = signupRoleControls\(role, loginBusy\)/);
  assert.match(roleBlock, /onRole=\{\(next\) => \{ setNotice\(''\); setRoleNudge\(false\); setRole\(next\); \}\}/);
  assert.match(roleBlock, /disabled=\{roleControls\.googleDisabled\}/);
  assert.match(roleBlock, /needsRole=\{roleControls\.googleNeedsRole\}/);
  assert.match(roleBlock, /GOOGLE_ROLE_FIRST/);
  assert.match(roleBlock, /setRoleNudge\(true\)/);
  assert.match(screen, /selected=\{role === 'owner'\}/);
  assert.match(screen, /selected=\{role === 'staff'\}/);
  assert.match(screen, /<Primary disabled=\{!role\} onClick=\{onNext\}>/);
  assert.match(screen, /signup\.continue/);
  assert.match(screen, /GOOGLE_ROLE_HINT/);
  assert.match(screen, /roleNudge/);
  assert.match(screen, /scrollIntoView/);
});
