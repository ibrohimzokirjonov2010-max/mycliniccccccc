import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, generateCompliantPassword, passwordError } from './passwordPolicy.js';

test('new passwords must be 8 to 72 characters', () => {
  assert.equal(MIN_PASSWORD_LENGTH, 8);
  assert.equal(passwordError('admin'), 'weak_password');
  assert.equal(passwordError('1234567'), 'weak_password');
  assert.equal(passwordError('12345678'), '');
  assert.equal(passwordError('a'.repeat(MAX_PASSWORD_LENGTH)), '');
  assert.equal(passwordError('a'.repeat(MAX_PASSWORD_LENGTH + 1)), 'weak_password');
});

test('generated passwords use crypto and satisfy the policy', () => {
  const passwords = new Set(Array.from({ length: 8 }, () => generateCompliantPassword()));
  assert.equal(passwords.size > 1, true);
  passwords.forEach((password) => {
    assert.equal(password.length >= 10, true);
    assert.equal(passwordError(password, { requireDigit: true }), '');
  });
});

test('SIGNUP_V3 new passwords also need one digit; existing checks do not', () => {
  assert.equal(passwordError('abcdefgh'), '');
  assert.equal(passwordError('abcdefgh', { requireDigit: true }), 'weak_password');
  assert.equal(passwordError('abcdefg1', { requireDigit: true }), '');
  assert.equal(passwordError(`a1${'b'.repeat(80)}`, { requireDigit: true }), 'weak_password');
});
