import assert from 'node:assert/strict';
import test from 'node:test';
import { namesFromPayment, noteForDisplay } from './noteDisplay.js';

test('a user note is shown and the technical block is not', () => {
  const notes = '[TECH_DATA]{"doctor_id":"usr-1","patient_name":"Ali"}\n[END_TECH]\nNaqd qoldi\n[ALLOCATED]';
  assert.equal(noteForDisplay(notes), 'Naqd qoldi');
});

test('technical notes become a plain plan line', () => {
  const notes = '[TECH_DATA]{"doctor_id":"usr-1","patient_name":"Mac","tooth":"21","service_name":"Plomba","plan_id":"treatmentplan-1"}[END_TECH]';
  assert.equal(noteForDisplay(notes), '21-tish · Plomba');
  assert.equal(noteForDisplay(notes).includes('usr-'), false);
});

test('patient and doctor names come from the row, then the technical block', () => {
  const names = namesFromPayment(
    { patient_id: 'p1', notes: '[TECH_DATA]{"doctor_id":"d1","patient_name":"Mac Macdeek","doctor_name":"Doktor"}[END_TECH]' },
    { patients: [{ id: 'p1', full_name: 'Mac Macdeek' }], doctors: [{ id: 'd1', name: 'Doktor' }] },
  );
  assert.equal(names.patientName, 'Mac Macdeek');
  assert.equal(names.doctorName, 'Doktor');
});
