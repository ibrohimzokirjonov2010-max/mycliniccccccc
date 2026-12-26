import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('saving a patient from the appointment sheet does not close the appointment', () => {
  const modal = read('../components/appointments/AppointmentModal.jsx');
  const appointments = read('../pages/Appointments.jsx');
  const mobile = read('../pages/MobileAppointmentsV2.jsx');
  const patientModal = read('../components/patients/PatientModal.jsx');
  const create = read('../api/base44Client.jsx');

  const handler = modal.slice(
    modal.indexOf('const handleNewPatientSaved'),
    modal.indexOf('const findConflictAt'),
  );
  assert.match(handler, /patient_id: newPat\.id/);
  assert.match(handler, /patient_name: newPat\.full_name/);
  assert.match(handler, /setCreatedPatients/);
  assert.match(handler, /invalidateQueries\(\{ queryKey: QUERY_KEYS\.patients \}\)/);
  assert.doesNotMatch(handler, /onSaved\(/);
  assert.doesNotMatch(handler, /onClose\(/);

  assert.match(modal, /patients=\{patientsForSelect\}/);
  assert.match(modal, /onSaved=\{handleNewPatientSaved\}/);
  assert.match(modal, /onOpenChange=\{handleAppointmentDialogOpenChange\}/);
  assert.match(modal, /if \(!next && showNewPatient\) return;/);

  // Desktop parent still closes only after the appointment itself is saved.
  assert.match(appointments, /closeModal\(\)/);
  assert.match(appointments, /onSaved=\{handleSaved\}/);
  assert.match(mobile, /onSaved=\{handleAppointmentSaved\}/);
  assert.match(mobile, /doctorFilterReady/);
  assert.match(mobile, /if \(doctorFilterReady\.current\) return prevSelectedDoctorId;/);

  // Failed patient save stays on the patient sheet with the translated error.
  assert.match(patientModal, /setError\(patientSaveErrorMessage\(err\)/);
  assert.match(patientModal, /Patient\.create\([\s\S]*\{ silent: true \}/);
  assert.match(patientModal, /if \(onSaved\) onSaved\(savedPatient\);\s*onClose\(\);/);

  // Create stamps the session clinic; a missing clinic_id is not the loss path.
  assert.match(create, /clinic_id: clinicId/);
});
