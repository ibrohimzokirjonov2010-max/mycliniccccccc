import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('calendar and patients doctor menus stack above the dialog card', () => {
  const dialog = read('../components/ui/dialog.jsx');
  const select = read('../components/ui/select.jsx');
  const modal = read('../components/patients/PatientModal.jsx');
  const flow = read('../components/patients/NewPatientFlow.jsx');
  const appointment = read('../components/appointments/AppointmentModal.jsx');

  assert.match(dialog, /z-\[120\]/);
  assert.match(select, /z-\[220\]/);
  assert.doesNotMatch(select, /z-\[110\]/);

  assert.match(modal, /data-patient-doctor-select/);
  assert.match(modal, /className="z-\[220\][^"]*" data-patient-doctor-select/);
  assert.doesNotMatch(modal, /z-\[110\]/);

  assert.match(flow, /data-patient-doctor-select/);
  assert.match(flow, /z-\[220\][^"]*" data-patient-doctor-select/);

  // Calendar opens PatientModal from the appointment sheet.
  assert.match(appointment, /<PatientModal/);
  assert.match(appointment, /onAddPatient=\{\(\) => setShowNewPatient\(true\)\}/);
});
