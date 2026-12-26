import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { slotsForDoctors } from './bookingHours.js';
import { buildClinicTimeSlots } from './clinicHours.js';
import {
  appointmentDoctor,
  appointmentIsOutsideWorkingHours,
  extendSlotsForAppointments,
  layoutOverlappingCards,
  slotIsOutsideWorkingHours,
} from './calendarGridSlots.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

const saturdayShort = {
  6: { active: true, start: '09:00', end: '14:00' },
  1: { active: true, start: '09:00', end: '18:00' },
};

test('Saturday ending 14:00 still renders a 15:00 appointment row', () => {
  const clinic = buildClinicTimeSlots(9, 18);
  const working = slotsForDoctors([{ workingHours: saturdayShort }], '2026-12-26', clinic);
  assert.deepEqual(working, ['09:00', '10:00', '11:00', '12:00', '13:00']);
  const slots = extendSlotsForAppointments(working, [
    { date: '2026-12-26', time: '15:00', duration: 30, status: 'Scheduled' },
  ], { dates: '2026-12-26' });
  assert.equal(slots.includes('13:00'), true);
  assert.equal(slots.includes('14:00'), true);
  assert.equal(slots.includes('15:00'), true);
  assert.equal(slotIsOutsideWorkingHours('15:00', working), true);
  assert.equal(slotIsOutsideWorkingHours('13:00', working), false);
  assert.equal(appointmentIsOutsideWorkingHours({ date: '2026-12-26', time: '15:00' }, working), true);
});

test('a 15:30 visit rounds down to the 15:00 slot and a long visit keeps the next hour', () => {
  const working = ['09:00', '10:00', '11:00', '12:00', '13:00'];
  const half = extendSlotsForAppointments(working, [
    { date: '2026-12-26', time: '15:30', duration: 30, status: 'Scheduled' },
  ], { dates: '2026-12-26' });
  assert.equal(half.includes('15:00'), true);
  assert.equal(half.includes('16:00'), false);
  const long = extendSlotsForAppointments(working, [
    { date: '2026-12-26', time: '15:00', duration: 90, status: 'Scheduled' },
  ], { dates: '2026-12-26' });
  assert.equal(long.includes('16:00'), true);
});

test('an early appointment stretches the range backward and cancelled rows stay optional', () => {
  const working = ['09:00', '10:00'];
  const early = extendSlotsForAppointments(working, [
    { date: '2026-12-26', time: '07:15', duration: 30, status: 'Scheduled' },
  ], { dates: '2026-12-26' });
  assert.deepEqual(early.slice(0, 3), ['07:00', '08:00', '09:00']);
  const withoutCancelled = extendSlotsForAppointments(working, [
    { date: '2026-12-26', time: '16:00', duration: 30, status: 'Cancelled' },
  ], { dates: '2026-12-26' });
  assert.equal(withoutCancelled.includes('16:00'), false);
  const withCancelled = extendSlotsForAppointments(working, [
    { date: '2026-12-26', time: '16:00', duration: 30, status: 'Cancelled' },
  ], { dates: '2026-12-26', includeCancelled: true });
  assert.equal(withCancelled.includes('16:00'), true);
});

test('week grids include appointments from every visible day', () => {
  const working = ['09:00', '10:00', '11:00', '12:00', '13:00'];
  const slots = extendSlotsForAppointments(working, [
    { date: '2026-12-21', time: '16:00', duration: 30, status: 'Scheduled' },
    { date: '2026-12-26', time: '15:00', duration: 30, status: 'Scheduled' },
    { date: '2026-12-28', time: '18:00', duration: 30, status: 'Scheduled' },
  ], { dates: ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'] });
  assert.equal(slots.includes('15:00'), true);
  assert.equal(slots.includes('16:00'), true);
  assert.equal(slots.includes('18:00'), false);
});

test('mobile, week, and day grids stretch slots and keep booking rules', () => {
  const mobile = read('../pages/MobileAppointmentsV2.jsx');
  const week = read('../components/appointments/CalendarView.jsx');
  const day = read('../components/appointments/DoctorDayGrid.jsx');
  assert.match(mobile, /extendSlotsForAppointments/);
  assert.match(mobile, /outsideWorkingHours/);
  assert.match(mobile, /slotIsOutsideWorkingHours/);
  assert.match(week, /extendSlotsForAppointments/);
  assert.match(week, /outsideWorkingHours/);
  assert.match(week, /outsideWorkingHoursShort/);
  assert.match(week, /layoutOverlappingCards/);
  assert.match(week, /selectedDoctorId/);
  assert.match(week, /scheduleSlotKind/);
  assert.match(day, /outsideWorkingHoursShort/);
  assert.match(day, /hourRows/);
  assert.doesNotMatch(mobile, /Ish vaqtidan tashqari/);
  const uz = JSON.parse(read('../i18n/translations/uz.json'));
  const ru = JSON.parse(read('../i18n/translations/ru.json'));
  const en = JSON.parse(read('../i18n/translations/en.json'));
  assert.equal(uz.appointments.outsideWorkingHours, 'Ish vaqtidan tashqari');
  assert.equal(ru.appointments.outsideWorkingHours, 'Вне рабочего времени');
  assert.equal(en.appointments.outsideWorkingHours, 'Outside working hours');
  assert.equal(uz.appointments.outsideWorkingHoursShort, 'Tashqari');
  assert.equal(ru.appointments.outsideWorkingHoursShort, 'Вне граф.');
  assert.equal(en.appointments.outsideWorkingHoursShort, 'Off-hours');
});

test('week cards follow the appointment doctor and overlapping visits split the cell', () => {
  const aliyev = { id: 'd1', name: 'Dr Aliyev', workingHours: saturdayShort };
  const karimova = { id: 'd2', name: 'Dr Karimova', workingHours: { 6: { active: true, start: '09:00', end: '18:00' } } };
  assert.equal(appointmentDoctor([aliyev, karimova], { doctor_id: 'd2' }).name, 'Dr Karimova');
  const laid = layoutOverlappingCards([{ id: 'a' }, { id: 'b' }]);
  assert.deepEqual(laid.map((row) => [row.lane, row.laneCount]), [[0, 2], [1, 2]]);
});
