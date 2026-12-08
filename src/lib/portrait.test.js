import assert from 'node:assert/strict';
import test from 'node:test';
import { usablePortrait } from './portrait.js';

test('a portrait is a real image, not a dash or a tiny data url', () => {
  assert.equal(usablePortrait(''), false);
  assert.equal(usablePortrait('--'), false);
  assert.equal(usablePortrait('data:image/png;base64,aaaa'), false);
  assert.equal(usablePortrait(`data:image/png;base64,${'a'.repeat(80)}`), true);
  assert.equal(usablePortrait('https://cdn.example/photo.jpg'), true);
});
