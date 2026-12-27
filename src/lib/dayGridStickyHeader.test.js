import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('desktop day-grid doctor headers stay opaque and above cards while scrolling', () => {
  const grid = read('src/components/appointments/DoctorDayGrid.jsx');
  const css = read('src/index.css');
  assert.match(grid, /data-testid="day-grid-doctor-header"/);
  assert.match(grid, /doc-grid-sticky-doctor sticky top-0 z-40/);
  assert.match(grid, /doc-grid-sticky-corner sticky top-0 left-0 z-50/);
  assert.match(grid, /absolute z-10 cursor-pointer overflow-hidden rounded-lg border/);
  assert.doesNotMatch(grid, /sticky top-0 z-30 min-w-0/);
  assert.doesNotMatch(grid, /overflow-hidden transition-colors border-t-4/);
  assert.match(css, /\.doc-grid-sticky-doctor/);
  assert.match(css, /background-color:\s*#ffffff/);
  assert.match(css, /\.doc-grid-sticky-doctor h4/);
  assert.match(css, /color:\s*#0f172a/);
  assert.match(css, /z-index:\s*40/);
});
