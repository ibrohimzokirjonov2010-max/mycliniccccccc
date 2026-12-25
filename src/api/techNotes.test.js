import assert from 'node:assert/strict';
import test from 'node:test';
import { preserveUnknownTechKeys } from './techNotes.js';

test('partial user update keeps tech keys that are not in the known field list', () => {
  const existing = '[TECH_DATA]{"workingHours":{"1":{"active":true}},"legacyFlag":true,"phone":"+998"}[END_TECH]\nnote';
  const outgoing = 'note';
  const kept = preserveUnknownTechKeys(existing, outgoing);
  assert.match(kept, /"legacyFlag":true/);
  assert.match(kept, /"workingHours"/);
  assert.match(kept, /\[END_TECH\]\nnote/);
});

test('outgoing tech keys win, and unknown stored keys stay', () => {
  const existing = '[TECH_DATA]{"legacyFlag":true,"color":"old"}[END_TECH]';
  const outgoing = '[TECH_DATA]{"color":"new"}[END_TECH]';
  const kept = preserveUnknownTechKeys(existing, outgoing);
  assert.match(kept, /"legacyFlag":true/);
  assert.match(kept, /"color":"new"/);
  assert.doesNotMatch(kept, /"color":"old"/);
});
