import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

test('bottom-pinned toasts re-anchor Sonner top toasts above the mobile dock', () => {
  assert.match(css, /toast-above-dock-v1/);
  assert.match(css, /\[data-sonner-toaster\] \[data-sonner-toast\]\[data-y-position='top'\]/);
  assert.match(css, /bottom:\s*0\s*!important/);
  assert.match(css, /--lift:\s*-1\s*!important/);
  assert.match(css, /@media \(max-width: 1023px\)/);
  assert.match(css, /bottom:\s*calc\(var\(--mobile-dock-clearance\) \+ 8px\)\s*!important/);
  assert.match(css, /--z-dock:\s*40/);
  assert.match(css, /--z-modal-overlay:\s*100/);
  assert.match(css, /--z-modal-sheet:\s*110/);
  assert.match(css, /z-index:\s*2147483000\s*!important/);
});
