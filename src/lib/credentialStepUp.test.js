import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { mintCredentialStepUp, verifyCredentialStepUp } from '../../api/_lib/credentialStepUp.js';
import { isStepUpRequired } from './credentialStepUpClient.js';

const env = { CRM_PASSWORD_VAULT_KEY: 'd'.repeat(64) };
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('step-up tokens accept user and clinic ids that contain a dot', () => {
  const actor = { userId: 'user.owner.1', clinicId: 'smile.dent' };
  const minted = mintCredentialStepUp(actor, env, 1_000);
  assert.equal(typeof minted.token, 'string');
  assert.equal(minted.token.split('.').length, 2);
  assert.equal(verifyCredentialStepUp(minted.token, actor, env, 1_000), true);
  assert.equal(verifyCredentialStepUp(minted.token, { userId: 'user.owner.1', clinicId: 'other.clinic' }, env, 1_000), false);
  assert.equal(verifyCredentialStepUp(minted.token, actor, env, minted.expires_at + 1), false);
});

test('a 401 step_up_required response clears the stored step-up and asks again', () => {
  assert.equal(isStepUpRequired({ status: 401, data: { error: 'step_up_required' } }), true);
  assert.equal(isStepUpRequired({ status: 401, data: { error: 'unauthorized' } }), false);
  assert.equal(isStepUpRequired({ status: 200, data: { ok: true } }), false);

  const staff = read('../pages/Staff.jsx');
  const panel = read('../components/settings/StaffCredentialsPanel.jsx');
  const table = read('../components/settings/StaffTableCredentialAccess.jsx');
  assert.match(staff, /isStepUpRequired\(result\)/);
  assert.match(staff, /setStepUpToken\(''\)/);
  assert.match(panel, /isStepUpRequired\(result\)/);
  assert.match(panel, /setStepUpToken\(''\)/);
  assert.match(panel, /setStepUpExpires\(0\)/);
  assert.match(table, /isStepUpRequired\(result\)/);
  assert.match(table, /access\.clearStepUp\(\)/);
});
