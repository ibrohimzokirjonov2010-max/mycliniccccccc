import assert from 'node:assert/strict';
import test from 'node:test';
import {
  patientListStatusLabelKey,
  patientMatchesQuery,
  resolvePatientListStatus,
} from './patientListStatus.js';

test('new visit status wins over a stored Active flag', () => {
  assert.equal(resolvePatientListStatus({ status: 'Active' }, { isNew: true }), 'new');
  assert.equal(resolvePatientListStatus({ status: 'Active' }, { isNew: false }), 'active');
});

test('waiting, treatment, and inactive statuses stay distinct', () => {
  assert.equal(resolvePatientListStatus({ status: 'Waiting' }), 'waiting');
  assert.equal(resolvePatientListStatus({ status: 'Davolanishda' }), 'treatment');
  assert.equal(resolvePatientListStatus({ status: 'Inactive' }), 'inactive');
  assert.equal(patientListStatusLabelKey('new'), 'patients.statusNewPatient');
  assert.equal(patientListStatusLabelKey('waiting'), 'patients.statusWaiting');
});

test('search matches name, phone digits, and patient id', () => {
  const patient = { id: 'patient-91ef', full_name: 'Odilov Murod', phone: '+998 24 234 23 43' };
  assert.equal(patientMatchesQuery(patient, 'murod'), true);
  assert.equal(patientMatchesQuery(patient, '24234'), true);
  assert.equal(patientMatchesQuery(patient, 'patient-91ef'), true);
  assert.equal(patientMatchesQuery(patient, 'yoq'), false);
});
