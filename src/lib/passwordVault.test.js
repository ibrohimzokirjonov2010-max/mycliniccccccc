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

test('truncated or tampered IV, tag, or ciphertext is rejected', () => {
  const blob = encryptPassword('ClinicPass1', env);
  const [prefix, iv, tag, data] = blob.split('.');
  const shortTag = Buffer.from(tag, 'base64url').subarray(0, 4).toString('base64url');
  const shortIv = Buffer.from(iv, 'base64url').subarray(0, 8).toString('base64url');
  const flipped = Buffer.from(data, 'base64url');
  flipped[0] ^= 1;
  assert.equal(decryptPassword(`${prefix}.${iv}.${shortTag}.${data}`, env), null);
  assert.equal(decryptPassword(`${prefix}.${shortIv}.${tag}.${data}`, env), null);
  assert.equal(decryptPassword(`${prefix}.${iv}.${tag}.${flipped.toString('base64url')}`, env), null);
  const badTag = Buffer.from(tag, 'base64url');
  badTag[0] ^= 1;
  assert.equal(decryptPassword(`${prefix}.${iv}.${badTag.toString('base64url')}.${data}`, env), null);
});
