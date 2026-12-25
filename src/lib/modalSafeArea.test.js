import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('modal overlays fill the physical iPhone viewport and use shared safe-area vars', () => {
  const css = read('src/index.css');
  const dialog = read('src/components/ui/dialog.jsx');
  const alert = read('src/components/ui/alert-dialog.jsx');
  const sheet = read('src/components/ui/sheet.jsx');

  assert.match(css, /modal-safe-area-v1/);
  assert.match(css, /--app-safe-top:\s*env\(safe-area-inset-top/);
  assert.match(css, /--app-safe-bottom:\s*env\(safe-area-inset-bottom/);
  assert.match(css, /\.app-overlay-fill/);
  assert.match(css, /height:\s*var\(--app-vvh, 100lvh\)/);
  assert.match(dialog, /app-overlay-fill/);
  assert.match(dialog, /data-radix-dialog-content/);
  assert.match(dialog, /var\(--app-safe-bottom\)/);
  assert.match(dialog, /var\(--app-vvh, 100lvh\)/);
  assert.doesNotMatch(dialog, /100dvh/);
  assert.match(alert, /app-overlay-fill/);
  assert.match(alert, /data-radix-alert-dialog-content/);
  assert.match(css, /\[data-radix-dialog-content\]:not\(\.app-modal-fullscreen\)/);
  assert.match(sheet, /app-overlay-fill/);
});

test('fullscreen mobile wizards pad headers below the status bar and footers above the home indicator', () => {
  const implantCss = read('src/components/implants/implantWizard.css');
  const implant = read('src/components/implants/ImplantForm.jsx');
  const patient = read('src/components/patients/NewPatientFlow.jsx');
  const plan = read('src/pages/MobileTreatmentPlansV2.jsx');
  const pay = read('src/components/payments/MobilePayView.jsx');
  const cases = read('src/pages/MobileCases.jsx');
  const drawer = read('src/components/layout/NativeMobileLayout.jsx');

  assert.match(implantCss, /padding:\s*calc\(8px \+ var\(--app-safe-top\)\)/);
  assert.match(implantCss, /height:\s*var\(--app-vvh, 100lvh\)/);
  assert.match(implant, /modal-header-safe/);
  assert.match(implant, /modal-footer-safe/);
  assert.match(patient, /var\(--app-safe-top\)/);
  assert.match(patient, /var\(--app-safe-bottom\)/);
  assert.match(patient, /app-modal-fullscreen/);
  assert.doesNotMatch(patient, /max-md:!h-\[100dvh\]/);
  assert.match(plan, /app-modal-fullscreen/);
  assert.match(plan, /modal-header-safe/);
  assert.match(plan, /modal-footer-safe/);
  assert.match(pay, /var\(--app-safe-top\)/);
  assert.match(pay, /var\(--app-safe-bottom\)/);
  assert.match(cases, /app-modal-fullscreen/);
  assert.match(drawer, /mobile-drawer-panel/);
  assert.match(drawer, /var\(--app-safe-top\)/);
  const toothSheet = read('src/components/patients/ToothChartCard.jsx');
  assert.match(toothSheet, /var\(--app-safe-top\)/);
  assert.match(toothSheet, /tooth-sheet-overlay/);
  assert.match(read('src/index.css'), /\[data-testid="tooth-sheet"\]/);
});

test('desktop dialog shell stays centered and does not force fullscreen chrome', () => {
  const dialog = read('src/components/ui/dialog.jsx');
  const css = read('src/index.css');
  assert.match(dialog, /left-\[50%\] top-\[50%\]/);
  assert.match(css, /@media \(max-width: 1023px\)/);
  assert.match(read('src/components/layout/AppLayout.jsx'), /flex h-screen overflow-hidden/);
});
