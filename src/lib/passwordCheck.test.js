import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import test from 'node:test';
import { checkPassword, isBcryptHash } from './passwordCheck.js';

test('plaintext passwords never match, including the old seed value', async () => {
  assert.equal(isBcryptHash('ava7'), false);
  assert.equal(await checkPassword('ava7', 'ava7'), false);
  assert.equal(await checkPassword('secret', ''), false);
  assert.equal(await checkPassword('', '$2a$10$abcdefghijklmnopqrstuu'), false);
});

test('a bcrypt hash still verifies', async () => {
  const hash = await bcrypt.hash('correct-horse', 4);
  assert.equal(isBcryptHash(hash), true);
  assert.equal(await checkPassword('correct-horse', hash), true);
  assert.equal(await checkPassword('wrong-horse', hash), false);
});
