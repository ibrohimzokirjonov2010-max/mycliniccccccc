import assert from 'node:assert/strict';
import test from 'node:test';
import { personInitials, usablePortrait } from './portrait.js';

test('a portrait is a real image, not a dash or a tiny data url', () => {
  assert.equal(usablePortrait(''), false);
  assert.equal(usablePortrait('--'), false);
  assert.equal(usablePortrait('null'), false);
  assert.equal(usablePortrait('undefined'), false);
  assert.equal(usablePortrait('data:image/png;base64,aaaa'), false);
  assert.equal(usablePortrait(`data:image/png;base64,${'a'.repeat(80)}`), false);
  assert.equal(usablePortrait(`data:image/png;base64,${'a'.repeat(4000)}`), true);
  assert.equal(usablePortrait('https://cdn.example/photo.jpg'), true);
});

test('initials are letters from the name, never a dash', () => {
  assert.equal(personInitials('TEST e2e 0812 Bemor'), 'TE');
  assert.equal(personInitials('0812'), '');
  assert.equal(personInitials(''), '');
});
