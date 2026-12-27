import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NETWORK_FAILURE_MESSAGE,
  createPatientSaveId,
  isNetworkFailure,
  patientCreatePlan,
  patientSaveErrorMessage,
  samePatientIdConflict,
} from './patientSave.js';

test('a lost fetch becomes the Uzbek retry message', () => {
  const thrown = new TypeError('Failed to fetch');
  const wrapped = { message: 'TypeError: Failed to fetch', code: '', details: '' };
  assert.equal(isNetworkFailure(thrown), true);
  assert.equal(isNetworkFailure(wrapped), true);
  assert.equal(isNetworkFailure({ status: 0 }), true);
  assert.equal(isNetworkFailure({ name: 'TypeError', message: 'Load failed' }), true);
  assert.equal(patientSaveErrorMessage(thrown), NETWORK_FAILURE_MESSAGE);
  assert.equal(patientSaveErrorMessage(wrapped), NETWORK_FAILURE_MESSAGE);
  assert.equal(isNetworkFailure({ code: '23505', message: 'duplicate key' }), false);
  assert.equal(isNetworkFailure({ code: 'PGRST204', message: 'Could not find the notes column' }), false);
  const raw = Object.assign(new Error('mock write failure'), { code: 'save_failed' });
  assert.equal(patientSaveErrorMessage(raw), 'Saqlanmadi, qayta urinib ko\'ring');
  assert.doesNotMatch(patientSaveErrorMessage(raw), /mock write failure/);
});

test('retry reuses the same client id and does not insert a second patient', () => {
  const id = createPatientSaveId();
  assert.match(id, /^patient-[a-z0-9]+$/);
  assert.notEqual(createPatientSaveId(), id);

  const existing = { id, full_name: 'Ali Valiyev' };
  assert.equal(patientCreatePlan({ id, existing, error: null }).action, 'reuse');
  assert.equal(patientCreatePlan({ id, existing: null, error: null }).action, 'insert');
  assert.equal(patientCreatePlan({
    id,
    existing: null,
    error: new TypeError('Failed to fetch'),
  }).action, 'network');

  const landed = {
    code: '23505',
    message: 'duplicate key value violates unique constraint "patients_pkey"',
    details: `Key (id)=(${id}) already exists.`,
  };
  assert.equal(samePatientIdConflict(landed, id), true);
  assert.equal(patientCreatePlan({ id, existing: null, error: landed }).action, 'reuse');

  const otherPhone = {
    code: '23505',
    message: 'duplicate key value violates unique constraint "patients_phone_key"',
    details: 'Key (clinic_id, phone)=(clinic-1, 998998181881) already exists.',
  };
  assert.equal(samePatientIdConflict(otherPhone, id), false);
  assert.equal(patientCreatePlan({ id, existing: null, error: otherPhone }).action, 'fail');
});
