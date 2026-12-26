import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  canSelectImplantChartTooth,
  implantChartArcs,
  implantChartFdis,
  implantChartPatientType,
  implantChartToothRole,
  IMPLANT_CHART_ADULT_LOWER,
  IMPLANT_CHART_ADULT_UPPER,
} from './implantFdiChart.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('adult implant chart lists all 32 teeth in Tish kartasi FDI order', () => {
  assert.deepEqual(IMPLANT_CHART_ADULT_UPPER, [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]);
  assert.deepEqual(IMPLANT_CHART_ADULT_LOWER, [38, 37, 36, 35, 34, 33, 32, 31, 41, 42, 43, 44, 45, 46, 47, 48]);
  const fdis = implantChartFdis('adult');
  assert.equal(fdis.length, 32);
  assert.equal(new Set(fdis).size, 32);
  const arcs = implantChartArcs('adult');
  assert.deepEqual(arcs.upperRight, [18, 17, 16, 15, 14, 13, 12, 11]);
  assert.deepEqual(arcs.upperLeft, [21, 22, 23, 24, 25, 26, 27, 28]);
  assert.deepEqual(arcs.lowerLeft, [38, 37, 36, 35, 34, 33, 32, 31]);
  assert.deepEqual(arcs.lowerRight, [41, 42, 43, 44, 45, 46, 47, 48]);
});

test('primary implant chart keeps 20 deciduous teeth in profile order', () => {
  assert.equal(implantChartPatientType(['18', '38']), 'adult');
  assert.equal(implantChartPatientType(['55']), 'child');
  const fdis = implantChartFdis('child');
  assert.equal(fdis.length, 20);
  assert.deepEqual(implantChartArcs('child').upperRight, [55, 54, 53, 52, 51]);
  assert.deepEqual(implantChartArcs('child').lowerLeft, [75, 74, 73, 72, 71]);
  assert.deepEqual(implantChartArcs('child').lowerRight, [81, 82, 83, 84, 85]);
});

test('clicking a case tooth or another case tab tooth selects that implant', () => {
  assert.equal(canSelectImplantChartTooth('18', ['18', '38', '46'], []), true);
  assert.equal(canSelectImplantChartTooth('38', ['18'], ['38', '46']), true);
  assert.equal(canSelectImplantChartTooth('11', ['18', '38', '46'], ['38']), false);
  assert.equal(canSelectImplantChartTooth('', ['18'], []), false);

  const active = implantChartToothRole('18', {
    caseFdis: ['18', '38', '46'],
    activeFdi: '18',
    selectableFdis: ['18', '38', '46'],
    otherImplantFdis: ['21'],
  });
  assert.deepEqual(active, { inCase: true, active: true, otherImplant: false, selectable: true });

  const sibling = implantChartToothRole('46', {
    caseFdis: ['18', '38', '46'],
    activeFdi: '18',
    selectableFdis: ['18', '38', '46'],
  });
  assert.equal(sibling.inCase, true);
  assert.equal(sibling.active, false);
  assert.equal(sibling.selectable, true);

  const other = implantChartToothRole('21', {
    caseFdis: ['18'],
    activeFdi: '18',
    otherImplantFdis: ['21'],
  });
  assert.equal(other.otherImplant, true);
  assert.equal(other.selectable, false);
});

test('Implant detail chart renders both arches without jaw tabs or clipped FDI order', () => {
  const chart = read('../components/implants/ImplantToothChart.jsx');
  const detail = read('../pages/ImplantDetail.jsx');
  const css = read('../index.css');

  assert.match(chart, /data-layout="profile-32"/);
  assert.match(chart, /odonto-jaw-upper/);
  assert.match(chart, /odonto-jaw-lower/);
  assert.match(chart, /arcs\.upperRight/);
  assert.match(chart, /arcs\.upperLeft/);
  assert.match(chart, /arcs\.lowerLeft/);
  assert.match(chart, /arcs\.lowerRight/);
  assert.match(chart, /\{t\.right\}/);
  assert.match(chart, /\{t\.left\}/);
  assert.match(chart, /onSelectTooth\?\.\(String\(fdi\)\)/);
  assert.doesNotMatch(chart, /jaw === 'upper'/);
  assert.doesNotMatch(chart, /odonto-jaw-lower\{display:none/);
  assert.doesNotMatch(chart, /ProfessionalOdontogram/);

  assert.doesNotMatch(detail, /phoneJaw/);
  assert.doesNotMatch(detail, /Yuqori jag'/);
  assert.doesNotMatch(detail, /Pastki jag'/);
  assert.doesNotMatch(detail, /jaw=\{phoneJaw\}/);
  assert.match(detail, /caseFdis=\{caseFdis\}/);
  assert.match(detail, /onSelectTooth=\{\(fdi\) =>/);
  assert.match(detail, /#\{fdi\}/);

  assert.match(css, /\.implant-fdi-chart \.odonto-cross/);
  assert.match(css, /min-width: 0 !important/);
  assert.match(css, /\.implant-fdi-chart \.odonto-side/);
  assert.match(css, /--odonto-pad: 28px/);
  assert.doesNotMatch(css, /\.implant-fdi-chart[\s\S]{0,400}min-width: 640px/);
  assert.doesNotMatch(css, /\.implant-fdi-chart[\s\S]{0,400}min-width: 720px/);
});
