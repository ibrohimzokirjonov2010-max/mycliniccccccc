import assert from 'node:assert/strict';
import test from 'node:test';
import { HOUR_ROW_PX, hourLabels, layoutDayCards, nowBadgeTop } from './dayGridLayout.js';

test('every clinic hour is one fixed row and a card does not change it', () => {
  assert.equal(HOUR_ROW_PX, 56);
  assert.deepEqual(hourLabels(9, 18), ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00']);
  const [card] = layoutDayCards([{ id: 'a', time: '10:00', duration: 90 }], { startHour: 9, endHour: 18 });
  assert.equal(card.top, HOUR_ROW_PX);
  assert.equal(card.height, 1.5 * HOUR_ROW_PX);
});

test('the now badge at 14:05 sits below the 14:00 label', () => {
  const top = nowBadgeTop({ now: '14:05', start: '09:00', rowPx: 80 });
  const labelTop = 5 * 80;
  assert.ok(top >= labelTop + 16);
});

test('overlapping appointments sit in side by side lanes', () => {
  const cards = layoutDayCards([
    { id: 'a', time: '10:00', duration: 60 },
    { id: 'b', time: '10:15', duration: 30 },
  ], { startHour: 9, endHour: 18 });
  assert.equal(cards[0].lane, 0);
  assert.equal(cards[1].lane, 1);
  assert.equal(cards[0].laneCount, 2);
  assert.equal(cards[1].laneCount, 2);
});
