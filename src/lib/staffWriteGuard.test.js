import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  forceNonAdminCreateRole,
  nonAdminSensitiveChange,
  scheduleChangeAllowed,
  staffDeleteDenied,
  stripNonAdminCreateSecrets,
} from '../../api/_lib/staffWriteGuard.js';

const hours = { 1: { active: true, start: '09:00', end: '18:00' } };
const notes = `[TECH_DATA]${JSON.stringify({
  workingHours: hours,
  page_access: { staff: true },
  color: '#0ea5e9',
  commission_rate: 30,
  phone: '+99890',
})}[END_TECH]\nIchki izoh`;

const owner = { userId: 'own-1', role: 'owner', admin: true, platform: false, clinicId: 'clinic-a' };
const admin = { userId: 'adm-1', role: 'admin', admin: true, platform: false, clinicId: 'clinic-a' };
const staffDoctor = { userId: 'doc-staff', role: 'doctor', admin: false, platform: false, clinicId: 'clinic-a' };
const plainDoctor = { userId: 'doc-plain', role: 'doctor', admin: false, platform: false, clinicId: 'clinic-a' };
const otherClinic = { userId: 'own-b', role: 'owner', admin: true, platform: false, clinicId: 'clinic-b' };

const ownerRow = { id: 'own-1', clinic_id: 'clinic-a', role: 'owner' };
const adminRow = { id: 'adm-1', clinic_id: 'clinic-a', role: 'admin' };
const doctorRow = {
  id: 'doc-2',
  clinic_id: 'clinic-a',
  role: 'doctor',
  commission_rate: 30,
  base_salary: 0,
  notes,
};
const clinicUsers = [ownerRow, adminRow, doctorRow, { id: 'doc-staff', role: 'doctor' }, { id: 'doc-plain', role: 'doctor' }];

test('non-admin cannot delete an owner, an admin, or themselves', () => {
  for (const actor of [staffDoctor, plainDoctor]) {
    assert.equal(staffDeleteDenied(actor, ownerRow), 'staff_delete_manager_forbidden');
    assert.equal(staffDeleteDenied(actor, adminRow), 'staff_delete_manager_forbidden');
    assert.equal(staffDeleteDenied(actor, { id: actor.userId, role: 'doctor' }), 'staff_delete_self_forbidden');
    assert.equal(staffDeleteDenied(actor, doctorRow), '');
  }
  assert.equal(staffDeleteDenied(owner, adminRow), '');
  assert.equal(staffDeleteDenied(admin, ownerRow), '');
  assert.equal(staffDeleteDenied(otherClinic, ownerRow), '');
});

test('non-admin staff writes cannot change sensitive fields', () => {
  const existing = doctorRow;
  assert.equal(nonAdminSensitiveChange(existing, { name: 'Aziza', phone: '+99891' }, notes), '');
  assert.equal(nonAdminSensitiveChange(existing, { workingHours: { 1: { active: false } } }, notes), 'staff_field_forbidden');
  assert.equal(nonAdminSensitiveChange(existing, { page_access: { staff: false } }, notes), 'staff_field_forbidden');
  assert.equal(nonAdminSensitiveChange(existing, { commission_rate: 10 }, notes), 'staff_field_forbidden');
  assert.equal(nonAdminSensitiveChange(existing, { base_salary: 1000 }, notes), 'staff_field_forbidden');
  assert.equal(nonAdminSensitiveChange(existing, { role: 'admin' }, notes), 'staff_field_forbidden');
  assert.equal(nonAdminSensitiveChange(existing, { clinic_id: 'clinic-b' }, notes), 'staff_field_forbidden');
  const changedNotes = notes.replace('Ichki izoh', 'Boshqa izoh');
  assert.equal(nonAdminSensitiveChange(existing, { notes: changedNotes }, changedNotes), 'staff_field_forbidden');
  const recolored = notes.replace('#0ea5e9', '#111111');
  assert.equal(nonAdminSensitiveChange(existing, { color: '#111111' }, recolored), '');
});

test('schedule rule matches the owner-set trigger for each actor', () => {
  const nextNotes = notes.replace('18:00', '16:00');
  assert.equal(scheduleChangeAllowed(owner, doctorRow, clinicUsers, notes, nextNotes), true);
  assert.equal(scheduleChangeAllowed(admin, doctorRow, clinicUsers, notes, nextNotes), true);
  assert.equal(scheduleChangeAllowed(staffDoctor, doctorRow, clinicUsers, notes, nextNotes), false);
  assert.equal(scheduleChangeAllowed(plainDoctor, { ...doctorRow, id: 'doc-plain' }, clinicUsers, notes, nextNotes), false);
  assert.equal(scheduleChangeAllowed(plainDoctor, doctorRow, clinicUsers, notes, notes), true);
  const soloDoctor = { userId: 'doc-plain', role: 'doctor', admin: false, platform: false };
  assert.equal(
    scheduleChangeAllowed(soloDoctor, { id: 'doc-plain', role: 'doctor' }, [{ id: 'doc-plain', role: 'doctor' }], notes, nextNotes),
    true,
  );
});

test('non-admin create forces a non-admin role and drops pay fields', () => {
  assert.equal(forceNonAdminCreateRole('owner'), 'doctor');
  assert.equal(forceNonAdminCreateRole('admin'), 'doctor');
  assert.equal(forceNonAdminCreateRole('receptionist'), 'receptionist');
  const stripped = stripNonAdminCreateSecrets({
    role: 'doctor',
    commission_rate: 40,
    base_salary: 5000000,
    page_access: { staff: true },
    workingHours: hours,
    notes,
  });
  assert.equal(stripped.commission_rate, undefined);
  assert.equal(stripped.base_salary, undefined);
  assert.equal(stripped.page_access, undefined);
  assert.equal(stripped.workingHours, undefined);
  assert.equal(String(stripped.notes).includes('workingHours'), false);
  assert.equal(String(stripped.notes).includes('commission_rate'), false);
});

test('save-staff wires the delete and field guards', () => {
  const auth = readFileSync(new URL('../../api/auth.js', import.meta.url), 'utf8');
  const client = readFileSync(new URL('../../src/api/base44Client.jsx', import.meta.url), 'utf8');
  assert.match(auth, /staffDeleteDenied\(actor, target\)/);
  assert.match(auth, /nonAdminSensitiveChange/);
  assert.match(auth, /scheduleChangeAllowed/);
  assert.match(auth, /forceNonAdminCreateRole/);
  assert.doesNotMatch(client, /saveUsers:/);
});
