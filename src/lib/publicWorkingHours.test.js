import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calendarWindowFromSchedule,
  displayPublicWorkingHours,
  formatPublicWorkingHours,
  parsePublicWorkingHours,
  rewriteWorkingHoursClock,
  scheduleFromClinic,
} from './publicWorkingHours.js';

test('formats contiguous weekday ranges', () => {
  assert.equal(
    formatPublicWorkingHours({ days: [1, 2, 3, 4, 5, 6], open: '09:00', close: '18:00' }),
    'Du–Sha: 09:00–18:00',
  );
});

test('formats all seven days as Har kuni', () => {
  assert.equal(
    formatPublicWorkingHours({ days: [1, 2, 3, 4, 5, 6, 7], open: '09:00', close: '18:00' }),
    'Har kuni: 09:00–18:00',
  );
});

test('formats non-contiguous days', () => {
  assert.equal(
    formatPublicWorkingHours({ days: [1, 2, 3, 4, 5, 7], open: '09:00', close: '18:00' }),
    'Du–Ju, Yak: 09:00–18:00',
  );
});

test('formats a single open day', () => {
  assert.equal(
    formatPublicWorkingHours({ days: [3], open: '10:00', close: '16:00' }),
    'Cho: 10:00–16:00',
  );
});

test('parses the canonical saved sentence', () => {
  const parsed = parsePublicWorkingHours('Du–Sha: 09:00–18:00');
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.days, [1, 2, 3, 4, 5, 6]);
  assert.equal(parsed.open, '09:00');
  assert.equal(parsed.close, '18:00');
});

test('parses hyphen and space legacy variants', () => {
  const parsed = parsePublicWorkingHours('Du-Sha 09:00-18:00');
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.days, [1, 2, 3, 4, 5, 6]);
  assert.equal(parsed.open, '09:00');
  assert.equal(parsed.close, '18:00');
});

test('parses Russian weekday labels', () => {
  const parsed = parsePublicWorkingHours('Пн–Сб: 09:00–18:00');
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.days, [1, 2, 3, 4, 5, 6]);
});

test('parses Har kuni as every day', () => {
  const parsed = parsePublicWorkingHours('Har kuni: 09:00–21:00');
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.days, [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(parsed.close, '21:00');
});

test('empty string falls back to Du–Sha 09:00–18:00', () => {
  const parsed = parsePublicWorkingHours('');
  assert.equal(parsed.ok, true);
  assert.equal(parsed.empty, true);
  assert.deepEqual(parsed.days, [1, 2, 3, 4, 5, 6]);
  assert.equal(parsed.open, '09:00');
  assert.equal(parsed.close, '18:00');
  assert.equal(formatPublicWorkingHours(parsed), 'Du–Sha: 09:00–18:00');
});

test('clock-only legacy text keeps default Du–Sha days', () => {
  const parsed = parsePublicWorkingHours('09:00 - 18:00');
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.days, [1, 2, 3, 4, 5, 6]);
  assert.equal(parsed.usedDefaultDays, true);
});

test('unusual custom legacy strings do not crash and stay unparsed', () => {
  const parsed = parsePublicWorkingHours('Kelishilgan holda, qo\'ng\'iroq qiling');
  assert.equal(parsed.ok, false);
  assert.equal(parsed.raw, 'Kelishilgan holda, qo\'ng\'iroq qiling');
  assert.equal(
    displayPublicWorkingHours({ working_hours: 'Kelishilgan holda, qo\'ng\'iroq qiling' }),
    'Kelishilgan holda, qo\'ng\'iroq qiling',
  );
});

test('invalid clock values fall back without throwing', () => {
  const parsed = parsePublicWorkingHours('Du–Sha: 99:99–88:88');
  assert.equal(typeof parsed.ok, 'boolean');
  assert.ok(Array.isArray(parsed.days));
});

test('rewriteWorkingHoursClock keeps custom days when calendar hours change', () => {
  assert.equal(
    rewriteWorkingHoursClock('Du–Ju, Yak: 09:00–18:00', 8, 20),
    'Du–Ju, Yak: 08:00–20:00',
  );
});

test('rewriteWorkingHoursClock leaves unusual legacy text unchanged', () => {
  assert.equal(
    rewriteWorkingHoursClock('Navbatchi shifokor', 9, 18),
    'Navbatchi shifokor',
  );
});

test('scheduleFromClinic uses calendar hours when working_hours is empty', () => {
  const schedule = scheduleFromClinic({
    working_hours: '',
    calendar_start_hour: 8,
    calendar_end_hour: 20,
  });
  assert.equal(schedule.open, '08:00');
  assert.equal(schedule.close, '20:00');
  assert.deepEqual(schedule.days, [1, 2, 3, 4, 5, 6]);
});

test('calendar window uses whole hours from the selected clock', () => {
  assert.deepEqual(
    calendarWindowFromSchedule({ open: '09:00', close: '18:00' }),
    { start: 9, end: 18 },
  );
  assert.deepEqual(
    calendarWindowFromSchedule({ open: '09:30', close: '18:30' }),
    { start: 9, end: 19 },
  );
});

test('parses Dush-Shan long Uzbek names', () => {
  const parsed = parsePublicWorkingHours('Dush - Shan: 09:00 - 18:00');
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.days, [1, 2, 3, 4, 5, 6]);
});

test('parses a weekly checkbox object instead of wiping the open days', () => {
  const parsed = parsePublicWorkingHours({
    1: { active: true, start: '08:00', end: '19:00' },
    2: { active: true, start: '08:00', end: '19:00' },
    3: { active: true, start: '08:00', end: '19:00' },
    4: { active: true, start: '08:00', end: '19:00' },
    5: { active: true, start: '08:00', end: '19:00' },
    6: { active: false, start: '09:00', end: '15:00' },
    0: { active: false, start: '09:00', end: '15:00' },
  });
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.days, [1, 2, 3, 4, 5]);
  assert.equal(parsed.open, '08:00');
  assert.equal(parsed.close, '19:00');
});
