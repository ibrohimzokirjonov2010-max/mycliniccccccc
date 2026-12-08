import assert from 'node:assert/strict';
import test from 'node:test';
import { savedAllergyText } from './allergyText.js';

test('allergy display is the typed text, not a rewritten label', () => {
  const typed = 'TEST Lidokain, Gipertoniya';
  assert.equal(savedAllergyText({ important_info: typed }), typed);
  assert.equal(savedAllergyText({ important_info: '  ' }), '');
});
