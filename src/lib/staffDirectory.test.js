import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodeStaffRecord,
  isClinicManagerRole,
  projectStaffForActor,
  projectStaffListForActor,
} from './staffDirectory.js';

const hours = { 1: { active: true, start: '09:00', end: '18:00' } };
const notes = `[TECH_DATA]${JSON.stringify({
  workingHours: hours,
  color: '#0ea5e9',
  page_access: { payments: true, staff: true },
  phone: '+998901112233',
  commission_rate: 30,
  base_salary: 5000000,
  telegram_chat_id: '12345',
  password: 'vault-secret',
  salary_type: 'percent',
})}[END_TECH]\nIchki izoh`;

const ownerRow = {
  id: 'own-1',
  clinic_id: 'smile',
  username: 'owner',
  name: 'Owner',
  full_name: 'Owner Owner',
  role: 'owner',
  phone: '+99890',
  specialty: 'Rahbar',
  commission_rate: 0,
  base_salary: 0,
  notes,
};

const doctorRow = {
  id: 'doc-1',
  clinic_id: 'smile',
  username: 'malika',
  name: 'Malika',
  full_name: 'Malika Karimova',
  role: 'doctor',
  specialty: 'Terapevt',
  commission_rate: 30,
  base_salary: 0,
  notes,
};

const otherDoctor = {
  ...doctorRow,
  id: 'doc-2',
  username: 'aziza',
  name: 'Aziza',
};

test('decodeStaffRecord lifts workingHours and strips password material from notes', () => {
  const decoded = decodeStaffRecord(doctorRow);
  assert.deepEqual(decoded.workingHours, hours);
  assert.equal(decoded.color, '#0ea5e9');
  assert.equal(String(decoded.notes).includes('vault-secret'), false);
  assert.equal(String(decoded.notes).includes('[TECH_DATA]'), false);
  assert.equal(decoded.password, undefined);
});

test('owner listing keeps notes, salary, and page_access', () => {
  const projected = projectStaffForActor(doctorRow, { userId: 'own-1', role: 'owner' });
  assert.equal(projected.notes.includes('Ichki izoh'), true);
  assert.equal(projected.commission_rate, 30);
  assert.equal(projected.base_salary, 0);
  assert.deepEqual(projected.page_access, { payments: true, staff: true });
  assert.deepEqual(projected.workingHours, hours);
  assert.equal(JSON.stringify(projected).includes('vault-secret'), false);
});

test('admin listing keeps current staff access', () => {
  const projected = projectStaffForActor(doctorRow, { userId: 'adm-1', role: 'admin' });
  assert.equal(typeof projected.notes, 'string');
  assert.equal(projected.commission_rate, 30);
  assert.deepEqual(projected.workingHours, hours);
  assert.equal(isClinicManagerRole('admin'), true);
});

test('doctor listing hides notes and internal staff data, keeps calendar fields', () => {
  const actor = { userId: 'doc-1', role: 'doctor' };
  const colleague = projectStaffForActor(otherDoctor, actor);
  assert.equal(colleague.notes, undefined);
  assert.equal(colleague.page_access, undefined);
  assert.equal(colleague.commission_rate, undefined);
  assert.equal(colleague.base_salary, undefined);
  assert.equal(colleague.telegram_chat_id, undefined);
  assert.equal(colleague.phone, undefined);
  assert.equal(colleague.username, undefined);
  assert.equal(colleague.id, 'doc-2');
  assert.equal(colleague.name, 'Aziza');
  assert.equal(colleague.role, 'doctor');
  assert.equal(colleague.color, '#0ea5e9');
  assert.deepEqual(colleague.workingHours, hours);
  assert.equal(JSON.stringify(colleague).includes('[TECH_DATA]'), false);
  assert.equal(JSON.stringify(colleague).includes('vault-secret'), false);
  assert.equal(JSON.stringify(colleague).includes('Ichki izoh'), false);
});

test('doctor listing keeps show_on_schedule without exposing raw notes', () => {
  const hiddenOwner = {
    ...ownerRow,
    notes: `[TECH_DATA]${JSON.stringify({ show_on_schedule: false, workingHours: hours })}[END_TECH]`,
  };
  const projected = projectStaffForActor(hiddenOwner, { userId: 'doc-1', role: 'doctor' });
  assert.equal(projected.notes, undefined);
  assert.equal(projected.show_on_schedule, false);
  assert.equal(JSON.stringify(projected).includes('[TECH_DATA]'), false);
});

test('doctor receives own profile fields without raw notes', () => {
  const own = projectStaffForActor(doctorRow, { userId: 'doc-1', role: 'doctor' });
  assert.equal(own.notes, undefined);
  assert.equal(own.username, 'malika');
  assert.equal(own.phone, '+998901112233');
  assert.deepEqual(own.page_access, { payments: true, staff: true });
  assert.deepEqual(own.workingHours, hours);
  assert.equal(own.commission_rate, undefined);
});

test('staff list projection is role scoped for owner, admin, and doctor', () => {
  const rows = [ownerRow, doctorRow, otherDoctor];
  const ownerList = projectStaffListForActor(rows, { userId: 'own-1', role: 'owner' });
  const adminList = projectStaffListForActor(rows, { userId: 'adm-1', role: 'admin' });
  const doctorList = projectStaffListForActor(rows, { userId: 'doc-1', role: 'doctor' });

  assert.equal(ownerList.every((row) => typeof row.notes === 'string'), true);
  assert.equal(adminList.every((row) => typeof row.notes === 'string'), true);
  assert.equal(doctorList.every((row) => row.notes == null), true);
  assert.equal(doctorList.every((row) => row.workingHours), true);
  assert.equal(doctorList.find((row) => row.id === 'doc-1').page_access.payments, true);
  assert.equal(doctorList.find((row) => row.id === 'doc-2').page_access, undefined);
});

test('clinic staff listing is served by the existing auth function', async () => {
  const fs = await import('node:fs');
  const auth = fs.readFileSync(new URL('../../api/auth.js', import.meta.url), 'utf8');
  const client = fs.readFileSync(new URL('../../src/api/base44Client.jsx', import.meta.url), 'utf8');
  assert.match(auth, /action === 'clinic-staff'/);
  assert.match(auth, /projectStaffListForActor/);
  assert.match(auth, /auth_clinic_staff_user/);
  assert.match(auth, /subject: String\(actor\.userId/);
  assert.match(client, /crmAuthApi\('clinic-staff'/);
  assert.match(client, /crmAuthApi\('clinic-staff', \{ method: 'GET', auth: true \}\)/);
  assert.doesNotMatch(client, /crmAuthApi\('clinic-staff', \{ auth: true, body:/);
  assert.match(client, /clinicStaffRowsOrSelf/);
  assert.match(client, /staff_list_unavailable/);
  assert.match(auth, /clinicStaff\(sb, actor\)/);
  assert.doesNotMatch(auth, /clinicStaff\(sb, req\)/);
  assert.equal(auth.includes('password_vault'), false);
});

test('non-admin clinic-staff failure does not fall back to a raw users select', async () => {
  const fs = await import('node:fs');
  const client = fs.readFileSync(new URL('../../src/api/base44Client.jsx', import.meta.url), 'utf8');
  const helper = client.slice(client.indexOf('async function clinicStaffRowsOrSelf'), client.indexOf('function sortStaffRows'));
  assert.match(helper, /staffActorIsManager/);
  assert.match(helper, /loadOwnStaffRow/);
  assert.match(helper, /throw staffListUnavailableError/);
  assert.match(client, /if \(error\?\.code === 402 \|\| error\?\.code === 'staff_list_unavailable'\) throw error/);
  assert.doesNotMatch(helper, /from\('users'\)\.select\([^)]*\)\.eq\('clinic_id'/);
});

test('doctor booking surfaces a staff-list failure and keeps the signed-in doctor', async () => {
  const fs = await import('node:fs');
  const appointments = fs.readFileSync(new URL('../../src/pages/Appointments.jsx', import.meta.url), 'utf8');
  const modal = fs.readFileSync(new URL('../../src/components/appointments/AppointmentModal.jsx', import.meta.url), 'utf8');
  const invoice = fs.readFileSync(new URL('../../src/components/treatments/TreatmentPlanInvoice.jsx', import.meta.url), 'utf8');
  assert.match(appointments, /staffListUnavailableBooking/);
  assert.match(appointments, /crm-staff-list-unavailable/);
  assert.match(modal, /staffListUnavailableBooking/);
  assert.match(modal, /workingHours: user\.workingHours/);
  assert.match(invoice, /whitespace-nowrap/);
});

test('invoice print keeps the footer with the last rows', async () => {
  const fs = await import('node:fs');
  const css = fs.readFileSync(new URL('../../src/components/invoices/invoicePaper.css', import.meta.url), 'utf8');
  const invoice = fs.readFileSync(new URL('../../src/components/treatments/TreatmentPlanInvoice.jsx', import.meta.url), 'utf8');
  assert.match(css, /invoice-print-end/);
  assert.match(css, /break-inside:\s*avoid/);
  assert.match(invoice, /invoice-print-end/);
  assert.match(invoice, /invoice-print-footer/);
  assert.match(invoice, /invoice-print-payments/);
  assert.match(invoice, /hasPaymentHistory/);
  assert.match(invoice, /no-print/);
  assert.match(css, /invoice-print-payments-heading/);
  assert.match(css, /break-after:\s*avoid/);
});

test('staff-granted listing keeps UI fields and hides pay by default', () => {
  const actor = {
    userId: 'rec-1',
    role: 'receptionist',
    notes: '[TECH_DATA]{"page_access":{"staff":true}}[END_TECH]',
  };
  const colleague = projectStaffForActor(otherDoctor, actor);
  assert.equal(colleague.username, 'aziza');
  assert.equal(colleague.phone, '+998901112233');
  assert.deepEqual(colleague.page_access, { payments: true, staff: true });
  assert.deepEqual(colleague.workingHours, hours);
  assert.equal(colleague.notes, undefined);
  assert.equal(colleague.commission_rate, undefined);
  assert.equal(colleague.base_salary, undefined);
  assert.equal(colleague.telegram_chat_id, undefined);
  const paid = projectStaffForActor(otherDoctor, { ...actor, seesPay: true });
  assert.equal(paid.commission_rate, 30);
  assert.equal(typeof paid.notes, 'string');
});

test('unsigned listing returns only public doctor fields', () => {
  const projected = projectStaffForActor(doctorRow, null);
  assert.deepEqual(Object.keys(projected).sort(), ['clinic_id', 'full_name', 'id', 'name', 'role', 'specialty'].sort());
  assert.equal(projected.notes, undefined);
  assert.equal(projected.workingHours, undefined);
});
