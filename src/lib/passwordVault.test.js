import assert from 'node:assert/strict';
import test from 'node:test';
import { decryptPassword, encryptPassword, vaultKeyFromEnv } from '../../api/_lib/passwordVault.js';

const env = { CRM_PASSWORD_VAULT_KEY: 'b'.repeat(64) };

test('vault encrypts and decrypts without storing plaintext', () => {
  const blob = encryptPassword('ClinicPass1', env);
  assert.equal(typeof blob, 'string');
  assert.match(blob, /^v1\./);
  assert.equal(blob.includes('ClinicPass1'), false);
  assert.equal(decryptPassword(blob, env), 'ClinicPass1');
});

test('a missing or wrong key cannot decrypt', () => {
  const blob = encryptPassword('ClinicPass1', env);
  assert.equal(encryptPassword('ClinicPass1', {}), null);
  assert.equal(decryptPassword(blob, { CRM_PASSWORD_VAULT_KEY: 'c'.repeat(64) }), null);
  assert.equal(vaultKeyFromEnv({}), null);
});
