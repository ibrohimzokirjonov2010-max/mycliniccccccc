import assert from 'node:assert/strict';
import test from 'node:test';
import { displayBrandName } from './brand.js';
import { clinicNameInputValue, clinicNameSaveValue } from './clinicNameSave.js';

test('untouched clinic name field saves the stored name, not the EvroDent alias', () => {
  const stored = 'ShifoCRM';
  const shown = clinicNameInputValue(stored);
  assert.equal(shown, 'ShifoCRM');
  assert.equal(displayBrandName(stored), 'EvroDent');
  assert.notEqual(shown, displayBrandName(stored));

  const payload = {
    id: 'clinic-1',
    phone: '+998901112233',
    name: clinicNameSaveValue(stored, displayBrandName(stored), { touched: false }),
  };
  assert.equal(payload.name, 'ShifoCRM');
  assert.notEqual(payload.name, 'EvroDent');
});

test('an empty stored name stays empty until the user types, and a typed name is saved', () => {
  assert.equal(clinicNameInputValue(null), '');
  assert.equal(clinicNameInputValue(''), '');
  assert.equal(clinicNameSaveValue('', 'EvroDent', { touched: false }), '');
  assert.equal(clinicNameSaveValue('My Clinic', 'EvroDent', { touched: true }), 'EvroDent');
  assert.equal(clinicNameSaveValue('Smile Dental', 'Smile Dental', { touched: false }), 'Smile Dental');
});
