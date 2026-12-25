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
  assert.match(header, /aria-label=\{t\('common\.filter'\)\}/);
  assert.match(header, /<HeaderAction ariaLabel=\{t\('treatmentPlan\.addNew'\)\}/);
  assert.match(header, /flex shrink-0 items-center gap-1/);
  assert.match(header, /whitespace-nowrap text-\[22px\]/);
  assert.match(header, /max-\[379px\]:sr-only/);
  assert.doesNotMatch(header, /<div className="mb-3">\s*<button type="button" aria-label=\{t\('common\.filter'\)\}/);

  const chips = source.slice(chipsStart, source.indexOf('{/* Treatment Plans List */}'));
  assert.match(chips, /data-testid="treatment-plan-status-chips"/);
  assert.match(chips, /flex flex-nowrap/);
  assert.match(chips, /overflow-x-auto/);
  assert.match(chips, /no-scrollbar/);
  assert.match(chips, /shrink-0 whitespace-nowrap/);
  assert.doesNotMatch(chips, /flex-wrap/);
  assert.match(chips, /t\('common\.all'\)/);
  assert.match(chips, /t\('treatmentPlan\.plannedShort'\)/);
  assert.match(chips, /t\('treatmentPlan\.inProgressShort'\)/);
  assert.match(chips, /t\('treatmentPlan\.completedShort'\)/);
});

test('mobile treatment plan cards wrap long surnames on a full-width name row', () => {
  const source = read('../pages/MobileTreatmentPlansV2.jsx');
  const list = source.slice(source.indexOf('{/* Treatment Plans List */}'), source.indexOf('{/* Dialog for Adding New Treatment Plan */}'));
  assert.match(list, /wrap-words text-\[16px\] font-extrabold leading-snug text-slate-900 line-clamp-2/);
  assert.match(list, /flex min-w-0 flex-wrap items-center justify-between/);
  assert.match(list, /data-testid="treatment-plan-card"/);
  assert.match(list, /w-9 h-9 rounded-full/);
  assert.match(list, /p-3 border border-slate-100/);
  assert.doesNotMatch(list, /break-words text-\[16px\]/);
  assert.doesNotMatch(list, /break-all/);
  assert.doesNotMatch(list, /w-12 h-12 rounded-full/);
});

test('mobile treatment plan meta keeps phone, status, and date on one compact row', () => {
  const source = read('../pages/MobileTreatmentPlansV2.jsx');
  const list = source.slice(source.indexOf('{/* Treatment Plans List */}'), source.indexOf('{/* Dialog for Adding New Treatment Plan */}'));
  assert.match(list, /text-xs text-slate-500 leading-tight/);
  assert.match(list, /ml-auto flex shrink-0 items-center gap-1.5/);
  assert.match(list, /h-5 px-1.5 rounded-full text-\[10px\] font-bold uppercase/);
  assert.match(list, /whitespace-nowrap text-\[11px\] text-slate-500/);
  assert.match(list, /h-1.5 bg-slate-100 rounded-full/);
  assert.doesNotMatch(list, /text-right shrink-0/);
  assert.doesNotMatch(list, /h-7 px-2.5 rounded-full text-\[12px\]/);
});

test('mobile treatment plan KPI labels fit inside 360px cards', () => {
  const source = read('../pages/MobileTreatmentPlansV2.jsx');
  const header = source.slice(source.indexOf('{/* Page Header (design extra-06) */}'), source.indexOf('{/* Status Filters'));
  assert.match(header, /data-testid="treatment-plan-kpis"/);
  assert.match(header, /grid grid-cols-3 gap-1.5/);
  assert.match(header, /flex flex-col items-center justify-center gap-0.5 min-w-0/);
  assert.match(header, /w-5 h-5 rounded-full/);
  assert.match(header, /text-\[10px\] font-bold text-slate-500 uppercase leading-tight tracking-tight/);
  assert.match(header, /whitespace-nowrap tabular-nums/);
  assert.match(header, /t\('treatmentPlan\.inProgressShort'\)/);
  assert.match(header, /t\('treatmentPlan\.totalPlans'\)/);
  assert.match(header, /t\('treatmentPlan\.totalEstimate'\)/);
  assert.doesNotMatch(header, /w-8 h-8 rounded-full/);
  assert.doesNotMatch(header, /text-\[11px\] font-bold text-slate-500 uppercase/);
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
