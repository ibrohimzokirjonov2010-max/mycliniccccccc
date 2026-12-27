import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  calendarCaption,
  calendarMonthNames,
  calendarWeekStartsOn,
  calendarWeekdayName,
  weekdayShortMondayFirst,
} from './weekdayLabels.js';

test('Uzbek calendar caption and weekdays match the clinic labels', () => {
  assert.equal(calendarWeekStartsOn(), 1);
  assert.deepEqual(calendarMonthNames('uz'), [
    'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun',
    'Iyul', 'Avgust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr',
  ]);
  assert.equal(calendarCaption(new Date(2026, 11, 25), 'uz'), 'Dekabr 2026');
  assert.deepEqual(weekdayShortMondayFirst('uz'), ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya']);
  assert.equal(calendarWeekdayName(new Date(2026, 11, 21), 'uz'), 'Du');
  assert.equal(calendarWeekdayName(new Date(2026, 11, 27), 'uz'), 'Ya');
});

test('Russian and English calendars use the active language', () => {
  assert.equal(calendarCaption(new Date(2026, 11, 25), 'ru'), 'Декабрь 2026');
  assert.equal(calendarWeekdayName(new Date(2026, 11, 21), 'ru'), 'Пн');
  assert.equal(calendarCaption(new Date(2026, 11, 25), 'en'), 'December 2026');
  assert.equal(calendarWeekdayName(new Date(2026, 11, 21), 'en'), 'Mon');
});

test('shared Calendar wrapper localizes caption and weekdays from the app language', () => {
  const src = readFileSync(new URL('../components/ui/calendar.jsx', import.meta.url), 'utf8');
  assert.match(src, /calendarCaption/);
  assert.match(src, /calendarWeekdayName/);
  assert.match(src, /weekStartsOn/);
  assert.match(src, /LanguageContext/);
  assert.doesNotMatch(src, /toLocaleString\("default"/);
});
