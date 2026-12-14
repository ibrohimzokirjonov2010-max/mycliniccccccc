import assert from 'node:assert/strict';
import test from 'node:test';
import { totp, verifyTotp } from './totp.js';

/** RFC 6238 appendix B, SHA1. Base32 of the ASCII seed 12345678901234567890. */
const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const VECTORS = [
  [59, '287082'],
  [1111111109, '081804'],
  [1111111111, '050471'],
  [1234567890, '005924'],
  [2000000000, '279037'],
];

test('RFC 6238 SHA1 vectors', () => {
  VECTORS.forEach(([seconds, code]) => {
    assert.equal(totp(SECRET, seconds * 1000), code, `T=${seconds}`);
  });
});

test('verify accepts the current code and one step of skew, and rejects a wrong code', () => {
  const now = 1111111111 * 1000;
  assert.equal(verifyTotp(SECRET, '050471', now), true);
  assert.equal(verifyTotp(SECRET, totp(SECRET, now - 30000), now), true);
  assert.equal(verifyTotp(SECRET, '000000', now), false);
  assert.equal(verifyTotp(SECRET, '12345', now), false);
  assert.equal(verifyTotp('', '050471', now), false);
});
