import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const css = read('../index.css');

test('mobile toasts share one bottom stack above the dock', () => {
  assert.match(css, /toast-above-dock-v1/);
  assert.doesNotMatch(css, /data-y-position='top'/);
  assert.doesNotMatch(css, /--lift:\s*-1/);
  assert.match(css, /@media \(max-width: 1023px\)/);
  assert.match(css, /bottom:\s*calc\(var\(--mobile-dock-clearance\) \+ 8px\)\s*!important/);
  assert.match(css, /--z-dock:\s*40/);
  assert.match(css, /--z-modal-overlay:\s*100/);
  assert.match(css, /--z-modal-sheet:\s*110/);
  assert.match(css, /z-index:\s*2147483000\s*!important/);

  const mobile = read('../pages/MobileSettings.jsx');
  const flow = read('../components/patients/NewPatientFlow.jsx');
  const appointment = read('../components/notifications/AppointmentAlerter.jsx');
  const app = read('../App.jsx');
  assert.doesNotMatch(mobile, /top-center/);
  assert.doesNotMatch(flow, /top-center/);
  assert.match(appointment, /innerWidth < 1024 \? \{\} : \{ position: 'top-center' \}/);
  assert.match(app, /isMobileToast \? 'bottom-center' : 'bottom-right'/);
  assert.match(app, /expand=\{isMobileToast\}/);
});
