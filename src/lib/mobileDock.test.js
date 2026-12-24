import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('iPhone canvas fills the physical screen instead of a short 100dvh shell', () => {
  const css = read('src/index.css');
  const native = read('src/components/layout/NativeMobileLayout.jsx');
  const manifest = read('public/manifest.json');
  const main = read('src/main.jsx');

  assert.match(css, /iphone-liquid-dock-v1/);
  assert.match(css, /--app-canvas:\s*#F8FAFC/);
  assert.match(css, /-webkit-fill-available/);
  assert.match(css, /100lvh/);
  assert.match(css, /--app-vvh/);
  assert.match(css, /\.mobile-app-shell/);
  assert.doesNotMatch(native, /height:\s*'100dvh'/);
  assert.match(native, /mobile-app-shell/);
  assert.match(manifest, /"background_color": "#F8FAFC"/);
  assert.match(main, /installViewportFill/);
});

test('mobile bottom nav is a floating Liquid Glass dock with safe-area clearance', () => {
  const css = read('src/index.css');
  const native = read('src/components/layout/NativeMobileLayout.jsx');
  const mobile = read('src/components/layout/MobileLayout.jsx');

  assert.match(css, /\.mobile-liquid-dock/);
  assert.match(css, /backdrop-filter:\s*blur\(28px\) saturate\(190%\)/);
  assert.match(css, /-webkit-backdrop-filter:\s*blur\(28px\) saturate\(190%\)/);
  assert.match(css, /rgba\(255, 255, 255, 0\.58\)/);
  assert.match(css, /--mobile-dock-bottom:\s*calc\(max\(var\(--app-safe-bottom\), 10px\) \+ 4px\)/);
  assert.match(native, /data-testid="mobile-liquid-dock"/);
  assert.match(native, /aria-current=\{isActive \? 'page' : undefined\}/);
  assert.match(native, /paddingBottom: 'var\(--mobile-dock-clearance\)'/);
  assert.doesNotMatch(native, /fixed bottom-0 left-0 right-0 bg-white\/90/);
  assert.doesNotMatch(mobile, /h-safe-area-inset-bottom bg-background/);
  assert.match(mobile, /mobile-liquid-dock/);
});

test('desktop shell stays a sidebar layout without the mobile dock', () => {
  const appLayout = read('src/components/layout/AppLayout.jsx');
  assert.match(appLayout, /<Sidebar/);
  assert.match(appLayout, /flex h-screen overflow-hidden bg-\[#F8FAFC\]/);
  assert.doesNotMatch(appLayout, /mobile-liquid-dock/);
});
