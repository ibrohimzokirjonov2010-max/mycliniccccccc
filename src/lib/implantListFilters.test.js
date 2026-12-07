import assert from 'node:assert/strict';
import test from 'node:test';
import { desktopImplantTab, implantMatchesBrand, isAllBrands, mobileImplantTab } from './implantListFilters.js';
import { doctorLeadEmptyCopy } from './leadAccess.js';

test('a saved show-all value from the other implant screen does not hide rows', () => {
  assert.equal(isAllBrands(null), true);
  assert.equal(isAllBrands('all'), true);
  assert.equal(isAllBrands('Dentium'), false);
  const rows = [
    { id: 'a', firma: 'Dentium' },
    { id: 'b', firma: 'Osstem' },
  ];
  assert.equal(rows.filter((row) => implantMatchesBrand(row, null)).length, 2);
  assert.equal(rows.filter((row) => implantMatchesBrand(row, 'all')).length, 2);
  assert.deepEqual(rows.filter((row) => implantMatchesBrand(row, 'Dentium')).map((row) => row.id), ['a']);
});

test('desktop and mobile implant tabs do not reuse each other\'s values', () => {
  assert.equal(desktopImplantTab('list'), 'all');
  assert.equal(desktopImplantTab('stats'), 'all');
  assert.equal(desktopImplantTab('control'), 'control');
  assert.equal(mobileImplantTab('all'), 'list');
  assert.equal(mobileImplantTab('implant'), 'list');
  assert.equal(mobileImplantTab('stats'), 'stats');
});

test('a doctor with no assigned leads gets the assigned-only empty state', () => {
  const doctor = doctorLeadEmptyCopy({ role: 'doctor', id: 'user-giw33ls' });
  assert.match(doctor.title, /biriktirilgan/);
  assert.match(doctor.detail, /administrator/);
  assert.equal(doctor.canAdd, true);
  const owner = doctorLeadEmptyCopy({ role: 'admin', id: 'user-3' });
  assert.equal(owner.title, 'Lidlar topilmadi');
  assert.equal(owner.canAdd, true);
});
