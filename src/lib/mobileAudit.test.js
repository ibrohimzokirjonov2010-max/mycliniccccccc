import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canRevealClinicKey,
  firstPatientField,
  MASKED_SECRET,
  patientStepFieldErrors,
  stripClinicSecrets,
  wizardCloseNeedsConfirm,
} from './mobileAudit.js';

test('a saved patient wizard closes without the unsaved confirm', () => {
  assert.equal(wizardCloseNeedsConfirm({ saved: true, step: 4, fullName: 'Ali', phone: '+998901112233' }), false);
  assert.equal(wizardCloseNeedsConfirm({ saved: false, step: 4, fullName: 'Ali' }), true);
  assert.equal(wizardCloseNeedsConfirm({ saved: false, step: 1, fullName: '', phone: '', address: '' }), false);
});

test('the next step names the first missing patient field', () => {
  const errors = patientStepFieldErrors({ lastName: '', firstName: 'Aziz', phoneDigits: '12', gender: '', doctorId: '' });
  assert.equal(errors.last_name.includes('Familiya'), true);
  assert.equal(firstPatientField(errors), 'last_name');
  assert.equal(firstPatientField(patientStepFieldErrors({
    lastName: 'Ali', firstName: 'Vali', phoneDigits: '901112233', gender: 'male', doctorId: 'd1',
  })), '');
});

test('clinic secrets are stripped and only the owner or admin may reveal them', () => {
  const clean = stripClinicSecrets({ api_key: 'sec_live_4g9abc', phone: '+998', license_key: 'lic' });
  assert.equal(clean.api_key, undefined);
  assert.equal(clean.license_key, undefined);
  assert.equal(clean.phone, '+998');
  assert.equal(canRevealClinicKey('owner'), true);
  assert.equal(canRevealClinicKey('admin'), true);
  assert.equal(canRevealClinicKey('doctor'), false);
  assert.equal(MASKED_SECRET.includes('sec_live'), false);
});
