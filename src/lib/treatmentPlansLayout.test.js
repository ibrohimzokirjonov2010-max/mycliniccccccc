import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('mobile treatment plans keep Filtr beside Yangi and status chips on one row', () => {
  const source = read('../pages/MobileTreatmentPlansV2.jsx');
  const headerStart = source.indexOf('{/* Page Header (design extra-06) */}');
  const chipsStart = source.indexOf('{/* Status Filters');
  assert.ok(headerStart >= 0, 'page header comment');
  assert.ok(chipsStart > headerStart, 'status chips follow the header');

  const header = source.slice(headerStart, chipsStart);
  assert.match(header, /aria-label="Filtr"/);
  assert.match(header, /<HeaderAction ariaLabel="Yangi reja"/);
  assert.match(header, /flex shrink-0 items-center gap-1/);
  assert.match(header, /whitespace-nowrap text-\[22px\]/);
  assert.match(header, /max-\[379px\]:sr-only/);
  assert.doesNotMatch(header, /<div className="mb-3">\s*<button type="button" aria-label="Filtr"/);

  const chips = source.slice(chipsStart, source.indexOf('{/* Treatment Plans List */}'));
  assert.match(chips, /data-testid="treatment-plan-status-chips"/);
  assert.match(chips, /flex flex-nowrap/);
  assert.match(chips, /overflow-x-auto/);
  assert.match(chips, /no-scrollbar/);
  assert.match(chips, /shrink-0 whitespace-nowrap/);
  assert.doesNotMatch(chips, /flex-wrap/);
  assert.match(chips, /Barchasi/);
  assert.match(chips, /Rejalangan/);
  assert.match(chips, /Jarayonda/);
  assert.match(chips, /Yakunlangan/);
});

test('mobile treatment plan cards wrap long surnames on a full-width name row', () => {
  const source = read('../pages/MobileTreatmentPlansV2.jsx');
  const list = source.slice(source.indexOf('{/* Treatment Plans List */}'), source.indexOf('{/* Dialog for Adding New Treatment Plan */}'));
  assert.match(list, /wrap-words text-\[16px\] font-extrabold text-slate-900/);
  assert.match(list, /flex flex-wrap items-start justify-between/);
  assert.doesNotMatch(list, /break-words text-\[16px\]/);
});

test('desktop treatment plans keep status chips on one scrollable row', () => {
  const source = read('../pages/TreatmentPlans.jsx');
  const chipsStart = source.indexOf('{/* Status Filter Tabs */}');
  assert.ok(chipsStart >= 0, 'desktop status chips');
  const chips = source.slice(chipsStart, chipsStart + 1800);
  assert.match(chips, /data-testid="treatment-plan-status-chips"/);
  assert.match(chips, /flex flex-nowrap/);
  assert.match(chips, /overflow-x-auto/);
  assert.match(chips, /no-scrollbar/);
  assert.match(chips, /shrink-0/);
  assert.match(source, /<HeaderAction/);
});
