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
  fdiHalfTabLabel,
  fdiMesialIsRight,
  fdiQuadrantLabelMeta,
  fdiTeethSideMeta,
} from './fdiNotation.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('adult chart rows keep upper order and put lower molars at the edges', () => {
  assert.deepEqual(ADULT_UPPER_ROW, [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]);
  assert.deepEqual(ADULT_LOWER_ROW, [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]);
  assert.deepEqual(ADULT_FDI_ARCS.lowerLeft, [48, 47, 46, 45, 44, 43, 42, 41]);
  assert.deepEqual(ADULT_FDI_ARCS.lowerRight, [31, 32, 33, 34, 35, 36, 37, 38]);
  assert.equal(ADULT_LOWER_ROW[0], 48);
  assert.equal(ADULT_LOWER_ROW[7], 41);
  assert.equal(ADULT_LOWER_ROW[8], 31);
  assert.equal(ADULT_LOWER_ROW[15], 38);
  assert.deepEqual(fdiChartRows('adult').lower, ADULT_LOWER_ROW);
});

test('primary chart rows keep upper order and put lower molars at the edges', () => {
  assert.deepEqual(CHILD_UPPER_ROW, [55, 54, 53, 52, 51, 61, 62, 63, 64, 65]);
  assert.deepEqual(CHILD_LOWER_ROW, [85, 84, 83, 82, 81, 71, 72, 73, 74, 75]);
  assert.deepEqual(CHILD_FDI_ARCS.lowerLeft, [85, 84, 83, 82, 81]);
  assert.deepEqual(CHILD_FDI_ARCS.lowerRight, [71, 72, 73, 74, 75]);
  assert.deepEqual(fdiChartRows('child').lower, CHILD_LOWER_ROW);
});

test('lower tooth art is mirrored so roots point distally in FDI order', () => {
  assert.equal(fdiChartImageFlip(36), true);
  assert.equal(fdiChartImageFlip(46), true);
  assert.equal(fdiChartImageFlip(48), true);
  assert.equal(fdiChartImageFlip(38), true);
  assert.equal(fdiChartImageFlip(75), true);
  assert.equal(fdiChartImageFlip(85), true);
  assert.equal(fdiChartImageFlip(16), false);
  assert.equal(fdiChartImageFlip(26), false);
  assert.equal(fdiChartImageFlip(55), false);
  assert.equal(fdiMesialIsRight(36), false);
  assert.equal(fdiMesialIsRight(46), true);
  const overlay = read('../components/patients/ToothSurfaceOverlay.jsx');
  assert.match(overlay, /screenLeftHalf = \[1, 4, 5, 8\]/);
  const chart = read('../components/patients/ToothChartCard.jsx');
  assert.match(chart, /fdiChartImageFlip\(fdi\) && 'tooth-art-mirror'/);
  const flow = read('../components/patients/NewPatientFlow.jsx');
  assert.match(flow, /transform: lower \? 'rotate\(180deg\)'/);
  assert.doesNotMatch(flow, /lower \? 'rotate\(180deg\)' : '', fdiChartImageFlip\(fdi\) \? 'scaleX\(-1\)'/);
});

test('quadrant maps to patient jaw and side for chart labels', () => {
  assert.deepEqual(fdiQuadrantLabelMeta(1), { jaw: 'upper', side: 'right' });
  assert.deepEqual(fdiQuadrantLabelMeta(2), { jaw: 'upper', side: 'left' });
  assert.deepEqual(fdiQuadrantLabelMeta(3), { jaw: 'lower', side: 'left' });
  assert.deepEqual(fdiQuadrantLabelMeta(4), { jaw: 'lower', side: 'right' });
  assert.deepEqual(fdiQuadrantLabelMeta(5), { jaw: 'upper', side: 'right' });
  assert.deepEqual(fdiQuadrantLabelMeta(6), { jaw: 'upper', side: 'left' });
  assert.deepEqual(fdiQuadrantLabelMeta(7), { jaw: 'lower', side: 'left' });
  assert.deepEqual(fdiQuadrantLabelMeta(8), { jaw: 'lower', side: 'right' });
  assert.deepEqual(fdiTeethSideMeta([48, 47, 46, 45, 44, 43, 42, 41]), {
    jaw: 'lower', side: 'right', from: '48', to: '41', range: '48–41',
  });
  assert.deepEqual(fdiTeethSideMeta([31, 32, 33, 34, 35, 36, 37, 38]), {
    jaw: 'lower', side: 'left', from: '31', to: '38', range: '31–38',
  });
  assert.equal(fdiHalfTabLabel(ADULT_UPPER_ROW.slice(0, 8), ADULT_LOWER_ROW.slice(0, 8)), '18–11 / 48–41');
  assert.equal(fdiHalfTabLabel(ADULT_UPPER_ROW.slice(8), ADULT_LOWER_ROW.slice(8)), '21–28 / 31–38');
  const arch = read('../components/implants/ImplantWizardArch.jsx');
  assert.match(arch, /fdiTeethSideMeta\(list\)/);
  assert.match(arch, /fdiHalfTabLabel/);
  assert.doesNotMatch(arch, /const side = right \? t\('remaining\.implants\.arch\.rightShort'\)/);
});

test('patient chart card reads the shared lower-row order and keeps FDI side labels', () => {
  const chart = read('../components/patients/ToothChartCard.jsx');
  assert.match(chart, /ADULT_LOWER = ADULT_LOWER_ROW/);
  assert.match(chart, /CHILD_LOWER = CHILD_LOWER_ROW/);
  assert.match(chart, /data-testid="jaw-scroll-lower"[\s\S]*toothChart\.right[\s\S]*odontogram\.left/);
  assert.doesNotMatch(chart, /ADULT_LOWER = \[38, 37, 36, 35, 34, 33, 32, 31, 41, 42, 43, 44, 45, 46, 47, 48\]/);
});
