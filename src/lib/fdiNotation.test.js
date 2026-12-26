import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ADULT_FDI_ARCS,
  ADULT_LOWER_ROW,
  ADULT_UPPER_ROW,
  CHILD_FDI_ARCS,
  CHILD_LOWER_ROW,
  CHILD_UPPER_ROW,
  fdiChartImageFlip,
  fdiChartRows,
  fdiMesialIsRight,
} from './fdiNotation.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('adult chart rows keep upper order and put lower molars at the edges', () => {
  assert.deepEqual(ADULT_UPPER_ROW, [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]);
  assert.deepEqual(ADULT_LOWER_ROW, [38, 37, 36, 35, 34, 33, 32, 31, 41, 42, 43, 44, 45, 46, 47, 48]);
  assert.deepEqual(ADULT_FDI_ARCS.lowerLeft, [38, 37, 36, 35, 34, 33, 32, 31]);
  assert.deepEqual(ADULT_FDI_ARCS.lowerRight, [41, 42, 43, 44, 45, 46, 47, 48]);
  assert.equal(ADULT_LOWER_ROW[0], 38);
  assert.equal(ADULT_LOWER_ROW[7], 31);
  assert.equal(ADULT_LOWER_ROW[8], 41);
  assert.equal(ADULT_LOWER_ROW[15], 48);
  assert.deepEqual(fdiChartRows('adult').lower, ADULT_LOWER_ROW);
});

test('primary chart rows keep upper order and put lower molars at the edges', () => {
  assert.deepEqual(CHILD_UPPER_ROW, [55, 54, 53, 52, 51, 61, 62, 63, 64, 65]);
  assert.deepEqual(CHILD_LOWER_ROW, [75, 74, 73, 72, 71, 81, 82, 83, 84, 85]);
  assert.deepEqual(CHILD_FDI_ARCS.lowerLeft, [75, 74, 73, 72, 71]);
  assert.deepEqual(CHILD_FDI_ARCS.lowerRight, [81, 82, 83, 84, 85]);
  assert.deepEqual(fdiChartRows('child').lower, CHILD_LOWER_ROW);
});

test('lower tooth art is mirrored and mesial faces the midline after the swap', () => {
  assert.equal(fdiChartImageFlip(36), true);
  assert.equal(fdiChartImageFlip(46), true);
  assert.equal(fdiChartImageFlip(75), true);
  assert.equal(fdiChartImageFlip(16), false);
  assert.equal(fdiMesialIsRight(36), true);
  assert.equal(fdiMesialIsRight(46), false);
  const overlay = read('../components/patients/ToothSurfaceOverlay.jsx');
  assert.match(overlay, /screenLeftHalf = \[1, 3, 5, 7\]/);
});

test('patient chart card reads the shared lower-row order and swaps lower side labels', () => {
  const chart = read('../components/patients/ToothChartCard.jsx');
  assert.match(chart, /ADULT_LOWER = ADULT_LOWER_ROW/);
  assert.match(chart, /CHILD_LOWER = CHILD_LOWER_ROW/);
  assert.match(chart, /data-testid="jaw-scroll-lower"[\s\S]*odontogram\.left[\s\S]*toothChart\.right/);
  assert.doesNotMatch(chart, /ADULT_LOWER = \[48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38\]/);
});
