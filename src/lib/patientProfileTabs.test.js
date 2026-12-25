import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  normalizeDesktopProfileTab,
  normalizeMobileProfileTab,
} from './patientProfileTabs.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

test('removed xray and consent URLs fall back to the tooth chart', () => {
  assert.equal(normalizeMobileProfileTab('xray'), 'main');
  assert.equal(normalizeMobileProfileTab('consent'), 'main');
  assert.equal(normalizeMobileProfileTab('photos'), 'main');
  assert.equal(normalizeMobileProfileTab('plan'), 'plan');
  assert.equal(normalizeDesktopProfileTab('xray'), 'info');
  assert.equal(normalizeDesktopProfileTab('consent'), 'info');
  assert.equal(normalizeDesktopProfileTab('photos'), 'info');
  assert.equal(normalizeDesktopProfileTab('xrays'), 'info');
  assert.equal(normalizeDesktopProfileTab('payments'), 'payments');
});

test('patient profile no longer offers Rentgen, Rozilik, or Ko‘p tanlash', () => {
  const mobile = read('../pages/MobilePatientProfile.jsx');
  const desktop = read('../pages/PatientProfile.jsx');
  const chart = read('../components/patients/ToothChartCard.jsx');
  const css = read('../index.css');

  assert.match(mobile, /normalizeMobileProfileTab/);
  assert.doesNotMatch(mobile, /id: 'xray'/);
  assert.doesNotMatch(mobile, /id: 'consent'/);
  assert.match(mobile, /profile-debt-banner/);
  assert.match(mobile, /overflow-x-auto/);

  assert.match(desktop, /normalizeDesktopProfileTab/);
  assert.doesNotMatch(desktop, /id: 'consent'/);
  assert.doesNotMatch(desktop, /id: 'photos'/);

  assert.doesNotMatch(chart, /Ko['‘’]p tanlash/);
  assert.match(chart, /toothChart\.adultShort/);
  assert.match(chart, /toothChart\.childShort/);
  assert.match(chart, /ADULT_LOWER = \[48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38\]/);

  assert.match(css, /tooth-chart-full[\s\S]*minmax\(0,/);
  assert.doesNotMatch(css, /tooth-chart-full \.odonto-jaw \{ width: max-content/);
  assert.match(chart, /tooth-status-bar/);
  assert.match(chart, /tooth-status-glow/);
  assert.doesNotMatch(chart, /tooth-status-dot/);
  assert.match(mobile, /whitespace-nowrap/);
});
