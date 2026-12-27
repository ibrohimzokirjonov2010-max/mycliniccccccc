import assert from 'node:assert/strict';
import test from 'node:test';
import { appearsOnSchedule, canToggleScheduleVisibility, scheduleDoctors } from './scheduleDoctors.js';
import { accessDecision, assistantMaySeeNav, staffMaySeeNav } from './roleNav.js';
import { isPageBlocked } from './pageAccess.js';
import { defaultPageAccessForRole, STAFF_ROLES } from './staffRoles.js';
import { clinicIsOpenOnJsDay, resolveClinicHours, resolveClinicOpenDays } from './clinicHours.js';
import { bookingTimeWarning, canBookSlot } from './bookingHours.js';
import { workingHoursForClinicSave } from './publicWorkingHours.js';

test('existing clinics without saved weekdays stay Monday through Saturday', () => {
  assert.deepEqual(resolveClinicOpenDays({}), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(resolveClinicHours({ calendar_start_hour: 8, calendar_end_hour: 20 }).days, [1, 2, 3, 4, 5, 6]);
  assert.equal(clinicIsOpenOnJsDay({}, 0), false);
  assert.equal(clinicIsOpenOnJsDay({}, 6), true);
});

test('saved working days close the calendar on unselected weekdays', () => {
  const clinic = { start: 9, end: 18, working_hours: 'Du–Ju: 09:00–18:00' };
  assert.deepEqual(resolveClinicOpenDays(clinic), [1, 2, 3, 4, 5]);
  assert.equal(clinicIsOpenOnJsDay(clinic, 6), false);
  assert.match(bookingTimeWarning(null, '2026-12-12', '10:00', clinic), /yopiq|closed|закрыта/i);
  assert.equal(canBookSlot({ workingHours: null, date: '2026-12-11', time: '10:00', clinic }).ok, true);
  const saved = workingHoursForClinicSave({
    workingHours: 'Du–Sha: 09:00–18:00',
    days: [1, 2, 3, 4, 5, 7],
    startHour: 8,
    endHour: 20,
  });
  assert.equal(saved, 'Du–Ju, Yak: 08:00–20:00');
});

test('owners stay on the schedule until they turn the flag off', () => {
  assert.equal(appearsOnSchedule({ role: 'admin', name: 'Owner' }), true);
  assert.equal(appearsOnSchedule({ role: 'owner', show_on_schedule: false }), false);
  assert.equal(appearsOnSchedule({ role: 'admin', notes: '[TECH_DATA]{"show_on_schedule":false}[END_TECH]' }), false);
  assert.equal(appearsOnSchedule({ role: 'doctor' }), true);
  assert.equal(appearsOnSchedule({ role: 'receptionist' }), false);
  assert.equal(appearsOnSchedule({ role: 'assistant' }), false);
  assert.equal(canToggleScheduleVisibility({ role: 'admin' }), true);
  assert.equal(canToggleScheduleVisibility({ role: 'doctor' }), false);
  assert.deepEqual(scheduleDoctors([
    { id: 'd1', role: 'doctor' },
    { id: 'a1', role: 'admin', show_on_schedule: false },
    { id: 'r1', role: 'receptionist' },
    { id: 's1', role: 'assistant' },
  ]).map((row) => row.id), ['d1']);
});

test('assistant stays least privilege and receptionist keeps clinic booking pages', () => {
  assert.ok(STAFF_ROLES.includes('assistant'));
  assert.deepEqual(defaultPageAccessForRole('assistant'), {
    patients: true,
    appointments: true,
    debts: false,
    inventory: false,
    payments: false,
    reports: false,
    expenses: false,
    staff: false,
  });
  const assistant = { role: 'assistant' };
  assert.equal(accessDecision({ user: assistant, pageKey: 'appointments' }), 'allow');
  assert.equal(accessDecision({ user: assistant, pageKey: 'patients' }), 'allow');
  assert.equal(accessDecision({ user: assistant, pageKey: 'payments' }), 'denied');
  assert.equal(accessDecision({ user: assistant, pageKey: 'staff' }), 'denied');
  assert.equal(accessDecision({ user: assistant, pageKey: 'expenses' }), 'denied');
  assert.equal(accessDecision({ user: { role: 'assistant', page_access: { payments: true } }, pageKey: 'payments' }), 'allow');
  assert.equal(isPageBlocked(assistant, '/payments'), true);
  assert.equal(isPageBlocked(assistant, '/appointments'), false);
  assert.equal(assistantMaySeeNav(assistant, '/payments'), false);
  assert.equal(staffMaySeeNav(assistant, '/appointments'), true);
  assert.equal(accessDecision({ user: { role: 'receptionist' }, pageKey: 'payments' }), 'allow');
  assert.equal(accessDecision({ user: { role: 'receptionist' }, pageKey: 'appointments' }), 'allow');
  assert.equal(appearsOnSchedule({ role: 'receptionist' }), false);
});
