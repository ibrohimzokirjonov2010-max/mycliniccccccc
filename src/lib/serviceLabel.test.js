import assert from 'node:assert/strict';
import test from 'node:test';
import { displayServiceName } from './serviceLabel.js';

test('a lowercase service name is capitalized only for display', () => {
  assert.equal(displayServiceName('olinadigan protez'), 'Olinadigan protez');
  assert.equal(displayServiceName('  Metallokeramika  '), 'Metallokeramika');
  assert.equal(displayServiceName(''), '');
});
