import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { twMerge } from 'tailwind-merge';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function doctorHeaderClass(grid) {
  const match = grid.match(/className=\{cn\(\s*"([^"]*doc-grid-sticky-doctor[^"]*)"/);
  assert.ok(match, 'doctor header className with doc-grid-sticky-doctor is missing');
  return match[1];
}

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

test('desktop day-grid doctor headers keep sticky and drop conflicting relative', () => {
  const grid = read('src/components/appointments/DoctorDayGrid.jsx');
  const css = read('src/index.css');
  const headerClass = doctorHeaderClass(grid);
  const merged = twMerge(headerClass);

  assert.match(headerClass, /(?:^|\s)sticky(?:\s|$)/);
  assert.match(headerClass, /(?:^|\s)top-0(?:\s|$)/);
  assert.doesNotMatch(headerClass, /(?:^|\s)relative(?:\s|$)/);
  assert.match(merged, /(?:^|\s)sticky(?:\s|$)/);
  assert.doesNotMatch(merged, /(?:^|\s)relative(?:\s|$)/);
  assert.match(css, /\.doc-grid-sticky-doctor\s*\{[^}]*position:\s*sticky/);
  assert.match(css, /\.doc-grid-sticky-doctor\s*\{[^}]*top:\s*0/);
});
