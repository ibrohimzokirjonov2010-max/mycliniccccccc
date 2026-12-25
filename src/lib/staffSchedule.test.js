import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bookingTimeWarning, canBookSlot, doctorGridHours, slotsForDoctors } from './bookingHours.js';
import {
  canEditOwnSchedule,
  canEditStaffSchedule,
  displayEndClock,
  hourlySlotsForWindow,
  isValidDayWindow,
  nextHourClock,
  scheduleEndMinutes,
  scheduleEndOptions,
  scheduleStartOptions,
  slotRangeLabel,
} from './staffSchedule.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

const mondayLate = {
  1: { active: true, start: '09:00', end: '21:00' },
  2: { active: true, start: '09:00', end: '18:00' },
  6: { active: false, start: '09:00', end: '15:00' },
  0: { active: false, start: '09:00', end: '15:00' },
};

const mondayMidnight = {
  1: { active: true, start: '09:00', end: '00:00' },
};

test('hour selects stay hourly and reach midnight', () => {
  const starts = scheduleStartOptions();
  const ends = scheduleEndOptions();
  assert.equal(starts[0], '00:00');
  assert.equal(starts.at(-1), '23:00');
  assert.equal(starts.includes('08:30'), false);
  assert.equal(ends.includes('21:00'), true);
  assert.equal(ends.at(-1), '00:00');
  assert.equal(displayEndClock('00:00'), '24:00');
  assert.equal(displayEndClock('24:00'), '24:00');
  assert.equal(ends.includes('08:30'), false);
  assert.equal(scheduleEndMinutes('00:00'), 24 * 60);
  assert.equal(scheduleEndMinutes('24:00'), 24 * 60);
  assert.equal(isValidDayWindow('09:00', '21:00'), true);
  assert.equal(isValidDayWindow('09:00', '00:00'), true);
  assert.equal(isValidDayWindow('21:00', '09:00'), false);
  assert.equal(isValidDayWindow('00:00', '00:00'), true);
});

test('saved Monday 09:00-21:00 calendar slots include 20:00 and the 20:00-21:00 range', () => {
  const clinic = ['09:00', '10:00', '17:00'];
  const slots = slotsForDoctors([{ workingHours: mondayLate }], '2026-12-07', clinic);
  assert.equal(slots[0], '09:00');
  assert.equal(slots.includes('17:00'), true);
  assert.equal(slots.includes('20:00'), true);
  assert.equal(slots.includes('21:00'), false);
  assert.equal(slotRangeLabel('17:00'), '17:00–18:00');
  assert.equal(slotRangeLabel('20:00'), '20:00–21:00');
  assert.equal(nextHourClock('20:00'), '21:00');
  assert.deepEqual(doctorGridHours([{ workingHours: mondayLate }], '2026-12-07', 9, 18), { start: 9, end: 21 });
  const clinicWindow = { start: 9, end: 18 };
  assert.equal(canBookSlot({ workingHours: mondayLate, date: '2026-12-07', time: '20:00', clinic: clinicWindow }).ok, true);
  assert.equal(canBookSlot({ workingHours: mondayLate, date: '2026-12-07', time: '21:00', clinic: clinicWindow }).ok, false);
});

test('end 00:00 is midnight so 23:00 stays inside the saved schedule', () => {
  const slots = slotsForDoctors([{ workingHours: mondayMidnight }], '2026-12-07', ['09:00', '17:00']);
  assert.equal(slots.includes('23:00'), true);
  assert.equal(hourlySlotsForWindow('09:00', '00:00').at(-1), '23:00');
  assert.equal(slotRangeLabel('23:00'), '23:00–24:00');
  assert.equal(bookingTimeWarning(mondayMidnight, '2026-12-07', '23:00', { start: 9, end: 18 }), '');
  assert.match(bookingTimeWarning(mondayMidnight, '2026-12-07', '00:00', { start: 9, end: 18 }), /09:00–24:00/);
  assert.deepEqual(doctorGridHours([{ workingHours: mondayMidnight }], '2026-12-07', 9, 18), { start: 9, end: 24 });
});

test('Barcha unions doctor windows and a missing schedule keeps clinic slots', () => {
  const clinic = ['09:00', '10:00', '17:00'];
  const union = slotsForDoctors([
    { workingHours: { 1: { active: true, start: '09:00', end: '18:00' } } },
    { workingHours: mondayLate },
  ], '2026-12-07', clinic);
  assert.equal(union.includes('20:00'), true);
  assert.deepEqual(slotsForDoctors([{ workingHours: null }], '2026-12-07', clinic), clinic);
  assert.deepEqual(slotsForDoctors([{ workingHours: mondayLate }], '2026-12-12', clinic), []);
});

test('employee cannot edit own schedule; owner and solo doctor can', () => {
  const owner = { id: 'own-1', role: 'admin' };
  const employee = { id: 'doc-1', role: 'doctor' };
  const solo = { id: 'solo-1', role: 'doctor' };
  assert.equal(canEditOwnSchedule(employee, [owner, employee]), false);
  assert.equal(canEditOwnSchedule(solo, [solo]), true);
  assert.equal(canEditOwnSchedule(owner, [owner, employee]), true);
  assert.equal(canEditStaffSchedule(owner), true);
  assert.equal(canEditStaffSchedule(employee), false);
});

test('migration locks employee hour writes and treats midnight as day end', () => {
  const sql = read('../../supabase/migrations/20261225140000_staff_schedule_owner_and_midnight.sql');
  assert.match(sql, /crm_reject_employee_schedule_change/);
  assert.match(sql, /working hours are set by the clinic owner/);
  assert.match(sql, /clinic_has_other_owner/);
  assert.match(sql, /NEW\.clinic_id IS NOT DISTINCT FROM crm_private\.jwt_clinic_id\(\)/);
  assert.match(sql, /end_min := 24 \* 60/);
  assert.match(sql, /hours IS NULL OR hours = '\{\}'::jsonb/);
  assert.doesNotMatch(sql, /DROP POLICY[\s\S]*crm_users_update/);
  assert.doesNotMatch(sql, /CREATE POLICY crm_users_update/);
  const settings = read('../pages/Settings.jsx');
  const mobile = read('../pages/MobileSettings.jsx');
  const calendar = read('../pages/MobileAppointmentsV2.jsx');
  assert.match(settings, /WeeklyScheduleEditor/);
  assert.match(mobile, /WeeklyScheduleEditor/);
  assert.equal((mobile.match(/settings\.schedule\.ownerSets/g) || []).length, 1);
  assert.match(calendar, /slotsForDoctors/);
  assert.match(calendar, /slotRangeLabel/);
  assert.match(mobile, /unsaved-changes-bar|UnsavedChangesBar/);
  assert.match(mobile, /overflow-x-clip/);
  assert.doesNotMatch(mobile, /min-h-screen bg-slate-50 overflow-x-hidden/);
  const bar = read('../components/settings/UnsavedChangesBar.jsx');
  const css = read('../index.css');
  assert.match(bar, /unsaved-changes-bar/);
  assert.match(css, /main padding already clears the header/);
  assert.match(css, /@media \(max-width: 1023px\)[\s\S]*\.unsaved-changes-bar[\s\S]*top:\s*6px/);
  assert.match(css, /\.unsaved-changes-bar[\s\S]*top:\s*8px/);
});
