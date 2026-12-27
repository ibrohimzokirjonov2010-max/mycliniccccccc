import assert from 'node:assert/strict';
import test from 'node:test';
import { doctorsVisibleOnSchedule, isDoctorOffOnDate } from './bookingHours.js';

const saturdayOff = {
  1: { active: true, start: '09:00', end: '18:00' },
  6: { active: false, start: '09:00', end: '15:00' },
};

const saturdayOn = {
  6: { active: true, start: '09:00', end: '15:00' },
};

test('a doctor with active:false on that weekday is off', () => {
  assert.equal(isDoctorOffOnDate(saturdayOff, '2026-12-26'), true);
  assert.equal(isDoctorOffOnDate(saturdayOn, '2026-12-26'), false);
  assert.equal(isDoctorOffOnDate(null, '2026-12-26'), false);
});

test('off doctors hide unless they already have a visit that day', () => {
  const doctors = [
    { id: 'sulton', name: 'Sulton', workingHours: saturdayOff },
    { id: 'alisher', name: 'Alisher', workingHours: saturdayOn },
  ];
  assert.deepEqual(
    doctorsVisibleOnSchedule(doctors, '2026-12-26', []).map((doc) => doc.id),
    ['alisher'],
  );
  assert.deepEqual(
    doctorsVisibleOnSchedule(doctors, '2026-12-26', [
      { id: 'a1', doctor_id: 'sulton', date: '2026-12-26', time: '14:00', status: 'Scheduled' },
    ]).map((doc) => doc.id),
    ['sulton', 'alisher'],
  );
});

test('cancelled visits do not keep an off doctor on the grid', () => {
  const doctors = [{ id: 'sulton', name: 'Sulton', workingHours: saturdayOff }];
  assert.deepEqual(
    doctorsVisibleOnSchedule(doctors, '2026-12-26', [
      { id: 'a1', doctor_id: 'sulton', date: '2026-12-26', time: '14:00', status: 'Cancelled' },
    ]),
    [],
  );
});
