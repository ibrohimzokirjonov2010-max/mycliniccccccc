import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('mobile layers keep page, sticky tabs, dock, overlay, then sheet', () => {
  const css = read('src/index.css');
  assert.match(css, /mobile-layer-order-v1/);
  assert.match(css, /--z-sticky:\s*30/);
  assert.match(css, /--z-dock:\s*40/);
  assert.match(css, /--z-modal-overlay:\s*100/);
  assert.match(css, /--z-modal-sheet:\s*110/);
  assert.match(css, /\.mobile-liquid-dock-wrap \{[\s\S]*z-index:\s*var\(--z-dock\)/);
  assert.match(css, /body:has\(\[data-app-overlay\]\) \.mobile-liquid-dock-wrap/);
  assert.match(css, /body:has\(\[data-testid="tooth-sheet"\]\) \.mobile-liquid-dock-wrap/);
  assert.match(css, /visibility:\s*hidden/);
});

test('tooth service sheet portals to body with a full-screen overlay', () => {
  const chart = read('src/components/patients/ToothChartCard.jsx');
  const mobile = read('src/pages/MobilePatientProfile.jsx');
  assert.match(chart, /createPortal\(/);
  assert.match(chart, /data-testid="tooth-sheet-overlay"/);
  assert.match(chart, /document\.body/);
  assert.match(chart, /data-app-overlay/);
  assert.doesNotMatch(chart, /z-\[60\].*tooth-sheet|tooth-sheet[\s\S]{0,80}z-\[60\]/);
  assert.match(mobile, /sheetOffset=\{0\}/);
  assert.doesNotMatch(mobile, /sheetOffset=\{84\}/);
});

test('other mobile sheets portal above the dock instead of sharing its stacking context', () => {
  const implants = read('src/pages/MobileImplants.jsx');
  const visit = read('src/pages/MobileVisitFlow.jsx');
  const staff = read('src/pages/Staff.jsx');
  const cases = read('src/pages/MobileCases.jsx');
  const history = read('src/pages/MobilePatientProfile.jsx');
  const dialog = read('src/components/ui/dialog.jsx');
  const alert = read('src/components/ui/alert-dialog.jsx');

  assert.match(implants, /createPortal\(sheet, document\.body\)/);
  assert.match(implants, /z-\[100\]/);
  assert.match(implants, /z-\[110\]/);
  assert.doesNotMatch(implants, /fixed inset-0 bg-black\/40 backdrop-blur-\[2px\] z-40/);
  assert.match(visit, /createPortal\(sheet, document\.body\)/);
  assert.match(staff, /createPortal\(drawer, document\.body\)/);
  assert.match(cases, /createPortal\(modal, document\.body\)/);
  assert.match(cases, /createPortal\(viewer, document\.body\)/);
  assert.match(history, /data-app-overlay/);
  assert.match(dialog, /data-app-overlay/);
  assert.match(alert, /data-app-overlay/);
  assert.match(alert, /z-\[120\]/);
});
