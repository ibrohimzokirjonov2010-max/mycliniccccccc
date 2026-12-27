import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('PatientModal shows one success toast and callers do not add another', () => {
  const modal = read('../components/patients/PatientModal.jsx');
  assert.match(modal, /Patient\.create\([\s\S]*\{ silent: true \}/);
  assert.match(modal, /Patient\.update\([\s\S]*\{ silent: true \}/);
  assert.match(modal, /toast\.success\(t\('remaining\.api\.saved'\)\)/);
  assert.equal((modal.match(/toast\.success/g) || []).length, 1);

  const callers = [
    '../pages/Patients.jsx',
    '../pages/Payments.jsx',
    '../pages/PatientProfile.jsx',
    '../pages/MobilePatientProfile.jsx',
    '../components/appointments/AppointmentModal.jsx',
    '../components/implants/ExtraServiceModal.jsx',
    '../components/implants/ImplantForm.jsx',
  ];
  for (const file of callers) {
    const source = read(file);
    const start = source.indexOf('<PatientModal');
    assert.ok(start >= 0, `${file} renders PatientModal`);
    const block = source.slice(start, start + 700);
    assert.doesNotMatch(block, /toast\.success/);
  }
});

test('silent reminder and finance follow-ups warn, and plan failure aborts before the appointment POST', () => {
  const modal = read('../components/appointments/AppointmentModal.jsx');
  const plan = read('../lib/appointmentPlan.js');
  assert.match(modal, /toast\.warning\(translate\('appointments\.reminderScheduleFailed'\)\)/);
  assert.match(modal, /toast\.warning\(t\('appointments\.financeUpdateFailed'\)\)/);
  assert.match(modal, /Plan is written first on purpose/);
  assert.match(modal, /userFacingWriteError\(error, t\('common\.saveFailedRetry'\)\)/);
  assert.match(plan, /Caller aborts the appointment POST when this throws/);
  const save = modal.slice(modal.indexOf('const handleSave'), modal.indexOf('const handleDelete'));
  assert.ok(save.indexOf('createPlanFromAppointmentServices') < save.indexOf('createAppointmentSafely'));
  assert.match(save, /toast\.success\(t\('remaining\.api\.saved'\)\)/);
});

test('mobile save moves the calendar to the saved appointment date and doctor chip', () => {
  const mobile = read('../pages/MobileAppointmentsV2.jsx');
  const modal = read('../components/appointments/AppointmentModal.jsx');
  assert.match(modal, /onSaved\(savedAppointment\)/);
  assert.match(mobile, /onSaved=\{handleAppointmentSaved\}/);
  assert.match(mobile, /setSelectedDate\(next\)/);
  assert.match(mobile, /setSelectedDoctorId\(view\.doctorId\)/);
  assert.match(mobile, /await loadData\(\{ date: view\.dateKey, doctorId: view\.doctorId, fresh: true \}\)/);
  assert.match(mobile, /shouldApplyMobileLoad/);
  assert.match(mobile, /mergeSavedAppointment/);
});
