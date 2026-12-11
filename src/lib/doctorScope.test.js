import assert from 'node:assert/strict';
import test from 'node:test';
import { doctorSeesClinicalRow, doctorsForImplantForm, isTestStaff } from './doctorScope.js';
import { dateKeyOf } from './clinicTime.js';

const doctor = { id: 'doc-1', name: 'Malika', role: 'doctor' };

test('a doctor sees a recall or implant saved under their id, their name, or an unassigned patient', () => {
  assert.equal(doctorSeesClinicalRow({ doctor_id: 'doc-1' }, doctor), true);
  assert.equal(doctorSeesClinicalRow({ doctor_id: null, doctor: 'Malika' }, doctor), true);
  assert.equal(doctorSeesClinicalRow({ doctor_id: null }, doctor, { id: 'p1' }), true);
  assert.equal(doctorSeesClinicalRow({ doctor_id: 'doc-2', doctor: 'Boshqa' }, doctor, { id: 'p1' }), false);
  assert.equal(doctorSeesClinicalRow({ doctor_id: null }, doctor, { main_treatment_provider: 'doc-2' }), false);
});

test('an implant doctor menu for a doctor is only that doctor, and test staff stay out of the clinic list', () => {
  const rows = [
    doctor,
    { id: 'doc-2', name: 'Aziza', role: 'doctor' },
    { id: 'test-1', name: 'TEST !', role: 'doctor' },
  ];
  assert.deepEqual(doctorsForImplantForm(rows, doctor).map((row) => row.id), ['doc-1']);
  assert.deepEqual(doctorsForImplantForm(rows, { id: 'own', role: 'admin', name: 'Owner' }).map((row) => row.id), ['doc-1', 'doc-2', 'test-1']);
  assert.equal(isTestStaff({ name: 'TEST !' }), true);
});

test('a timed instant uses the Asia/Tashkent calendar day', () => {
  assert.equal(dateKeyOf('2026-12-07T19:05:00.000Z'), '2026-12-08');
  assert.equal(dateKeyOf('2026-12-07T21:28:00.000Z'), '2026-12-08');
  assert.equal(dateKeyOf('2026-12-07T21:28:00+00:00'), '2026-12-08');
  assert.equal(dateKeyOf('2026-12-07 21:28:00+00'), '2026-12-08');
  assert.equal(dateKeyOf('2026-12-07T00:00:00.000Z'), '2026-12-07');
  assert.equal(dateKeyOf('2026-12-07'), '2026-12-07');
});
