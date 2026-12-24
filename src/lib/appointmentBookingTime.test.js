import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  PAST_TIME_WARNING,
  buildManualTenMinuteSlots,
  coerceTypedAppointmentTime,
  formatAppointmentTimeForWrite,
  isAppointmentTimePast,
  isTenMinuteAppointmentTime,
  normalizeAppointmentTime,
  pastTimeDecision,
  shouldBlockPastAppointmentSave,
  snapAppointmentTimeToTenMinutes,
} from './appointmentBookingTime.js';
import { buildAppointmentWritePayload } from './appointmentWrite.js';
import { buildClinicTimeSlots } from './clinicHours.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

/** 24 Dec 2026 16:05 Asia/Tashkent = 11:05 UTC. */
const NOW = new Date('2026-12-24T11:05:00.000Z');

test('manual 10-minute times stay intact and are not rounded to the hour', () => {
  for (const time of ['16:00', '16:10', '16:20', '16:30', '16:40', '16:50']) {
    assert.equal(normalizeAppointmentTime(time), time);
    assert.equal(isTenMinuteAppointmentTime(time), true);
    assert.equal(snapAppointmentTimeToTenMinutes(time), time);
    assert.equal(formatAppointmentTimeForWrite(`${time}:00`), time);
    const payload = buildAppointmentWritePayload({
      patient_id: 'p1',
      doctor_id: 'd1',
      date: '2026-12-24',
      time,
      duration: 30,
      status: 'Scheduled',
    });
    assert.equal(payload.time, time);
  }
  assert.equal(isTenMinuteAppointmentTime('16:07'), false);
  assert.equal(snapAppointmentTimeToTenMinutes('16:07'), '16:10');
  assert.equal(snapAppointmentTimeToTenMinutes('16:10'), '16:10');
  assert.equal(normalizeAppointmentTime('16:2'), '');
  assert.equal(normalizeAppointmentTime('16:20'), '16:20');
  assert.equal(coerceTypedAppointmentTime('16:7'), '16:07');
  assert.equal(snapAppointmentTimeToTenMinutes(coerceTypedAppointmentTime('16:7')), '16:10');
  assert.equal(coerceTypedAppointmentTime('25:00'), '');
});

test('quick available slots keep the clinic hour grid', () => {
  assert.deepEqual(buildClinicTimeSlots(9, 18), [
    '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00',
  ]);
  const manual = buildManualTenMinuteSlots(9, 18);
  assert.equal(manual.includes('16:10'), true);
  assert.equal(manual.includes('16:20'), true);
  assert.equal(manual.includes('16:40'), true);
  assert.equal(manual.includes('16:50'), true);
  assert.equal(manual.includes('16:00'), true);
  assert.equal(manual[0], '09:00');
  assert.equal(manual.at(-1), '17:50');
});

test('past-time detection warns with the required Uzbek text', () => {
  assert.equal(PAST_TIME_WARNING, "Bu vaqt o'tib ketgan, boshqa vaqtni tanlang");
  assert.equal(isAppointmentTimePast('16:00', '2026-12-24', NOW), true);
  assert.equal(isAppointmentTimePast('16:10', '2026-12-24', NOW), false);
  assert.equal(isAppointmentTimePast('10:00', '2026-12-23', NOW), true);
  assert.equal(isAppointmentTimePast('09:00', '2026-12-25', NOW), false);

  const clickedPastSlot = pastTimeDecision({ date: '2026-12-24', time: '16:00', now: NOW });
  assert.equal(clickedPastSlot.past, true);
  assert.equal(clickedPastSlot.blocked, true);
  assert.equal(clickedPastSlot.warning, "Bu vaqt o'tib ketgan, boshqa vaqtni tanlang");

  const manualPast = pastTimeDecision({ date: '2026-12-24', time: '15:50', now: NOW });
  assert.equal(manualPast.blocked, true);
  assert.equal(manualPast.warning, PAST_TIME_WARNING);

  const submitPast = shouldBlockPastAppointmentSave({
    isEdit: false,
    date: '2026-12-24',
    time: '16:00',
    now: NOW,
  });
  assert.equal(submitPast, true);
});

test('future and still-open 10-minute times are accepted', () => {
  const futureTen = pastTimeDecision({ date: '2026-12-24', time: '16:10', now: NOW });
  assert.equal(futureTen.past, false);
  assert.equal(futureTen.blocked, false);
  assert.equal(futureTen.warning, '');

  const tomorrow = pastTimeDecision({ date: '2026-12-25', time: '09:20', now: NOW });
  assert.equal(tomorrow.blocked, false);

  assert.equal(shouldBlockPastAppointmentSave({
    isEdit: false,
    date: '2026-12-24',
    time: '16:40',
    now: NOW,
  }), false);
});

test('editing a historical appointment can keep its original past time', () => {
  assert.equal(shouldBlockPastAppointmentSave({
    isEdit: true,
    date: '2026-12-20',
    time: '10:00',
    originalDate: '2026-12-20',
    originalTime: '10:00',
    now: NOW,
  }), false);

  assert.equal(shouldBlockPastAppointmentSave({
    isEdit: true,
    date: '2026-12-20',
    time: '11:10',
    originalDate: '2026-12-20',
    originalTime: '10:00',
    now: NOW,
  }), true);
});

test('new appointment modal wires 10-minute manual time and past-slot warning', () => {
  const modal = read('../components/appointments/AppointmentModal.jsx');
  assert.match(modal, /PAST_TIME_WARNING/);
  assert.match(modal, /Bu vaqt o'tib ketgan, boshqa vaqtni tanlang/);
  assert.match(modal, /data-minute-step="10"/);
  assert.match(modal, /data-testid="appointment-manual-time"/);
  assert.match(modal, /snapAppointmentTimeToTenMinutes/);
  assert.match(modal, /data-testid="appointment-past-warning"/);
  assert.match(modal, /shouldBlockPastAppointmentSave/);
  const slotPast = modal.slice(modal.indexOf('if (isPastSlot && !keepHistorical)'), modal.indexOf('if (offSchedule && !isClinicManager(user))'));
  assert.doesNotMatch(slotPast, /toast\.warning/);
  assert.match(modal, /isAppointmentTimePast/);
  assert.doesNotMatch(modal, /disabled=\{isPast/);
  assert.match(modal, /legendPast/);
  assert.match(modal, /saveLockRef/);
  assert.match(modal, /appointment-sheet-body/);
  assert.doesNotMatch(modal, /max-h-\[180px\] overflow-y-auto/);
});
