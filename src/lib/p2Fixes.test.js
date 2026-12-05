import assert from 'node:assert/strict';
import test from 'node:test';
import { formatClinicMoney } from './currencyLabel.js';
import { lookupTranslation } from '../i18n/lookup.js';
import {
  ALL_BRANCHES_ID,
  branchIdForWrite,
  branchQueryOr,
  branchScopeFromStorage,
  inheritedBranchId,
  replaceBranch,
  scopeRowsToBranch,
} from './branchScope.js';
import { sqlOrderColumn } from './listOrder.js';
import { createClinicalEntry, displayConsentTitle } from '../utils/clinicalChart.js';

function memoryStorage(seed = {}) {
  const data = { ...seed };
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => { data[key] = String(value); },
  };
}

test('a chosen branch hides other branches and keeps unassigned rows on the primary', () => {
  const rows = [
    { id: 'a', branch_id: '2' },
    { id: 'b', branch_id: '9' },
    { id: 'c' },
  ];
  const storage = memoryStorage({ clinic_branch_id: '2', clinic_primary_branch_id: '2', user_role: 'admin' });
  const scope = branchScopeFromStorage(storage);
  assert.deepEqual(scopeRowsToBranch(rows, scope).map((row) => row.id), ['a', 'c']);
  const other = branchScopeFromStorage(memoryStorage({ clinic_branch_id: '9', clinic_primary_branch_id: '2', user_role: 'admin' }));
  assert.deepEqual(scopeRowsToBranch(rows, other).map((row) => row.id), ['b']);
  const everyone = branchScopeFromStorage(memoryStorage({ clinic_branch_id: ALL_BRANCHES_ID, user_role: 'admin' }));
  assert.equal(scopeRowsToBranch(rows, everyone).length, 3);
  const implied = branchScopeFromStorage(memoryStorage({ clinic_primary_branch_id: '2', user_role: 'admin' }));
  assert.deepEqual(scopeRowsToBranch(rows, implied).map((row) => row.id), ['a', 'c']);
});

test('the server filter keeps unassigned rows only on the primary branch', () => {
  const primary = branchScopeFromStorage(memoryStorage({ clinic_branch_id: '2', clinic_primary_branch_id: '2', user_role: 'admin' }));
  assert.equal(branchQueryOr(primary), 'branch_id.eq.2,branch_id.is.null');
  const other = branchScopeFromStorage(memoryStorage({ clinic_branch_id: '9', clinic_primary_branch_id: '2', user_role: 'admin' }));
  assert.equal(branchQueryOr(other), 'branch_id.eq.9');
  const everyone = branchScopeFromStorage(memoryStorage({ clinic_branch_id: ALL_BRANCHES_ID, user_role: 'admin' }));
  assert.equal(branchQueryOr(everyone), '');
  const doctor = branchScopeFromStorage(memoryStorage({ clinic_branch_id: '9', clinic_primary_branch_id: '2', user_role: 'doctor' }));
  assert.equal(branchQueryOr(doctor), '');
  assert.equal(inheritedBranchId('9', '2'), '9');
  assert.equal(inheritedBranchId(null, '2'), '2');
  assert.equal(inheritedBranchId('', '2'), '2');
  assert.equal(inheritedBranchId(undefined, ''), '');
});

test('doctors are not filtered or stamped with a branch', () => {
  const storage = memoryStorage({ clinic_branch_id: '9', clinic_primary_branch_id: '2', user_role: 'doctor' });
  assert.equal(branchScopeFromStorage(storage).mode, 'all');
  assert.equal(branchIdForWrite(storage), '');
  assert.equal(branchIdForWrite(memoryStorage({ clinic_branch_id: '9', user_role: 'admin' })), '9');
  assert.equal(branchIdForWrite(memoryStorage({ clinic_branch_id: 'local-1', clinic_primary_branch_id: '2', user_role: 'admin' })), '');
});

test('branch edit keeps the id and requires a name', () => {
  const next = replaceBranch([{ id: '4', name: 'Old', address: '', phone: '', is_primary: true }], '4', { name: 'Chilonzor', address: 'A', phone: '+998' }, 'c1');
  assert.equal(next[0].name, 'Chilonzor');
  assert.equal(next[0].is_primary, true);
  assert.throws(() => replaceBranch(next, '4', { name: '  ' }, 'c1'));
});

test('payment lists order by the date column, not the import clock', () => {
  assert.equal(sqlOrderColumn('Payment', '-date'), 'date');
  assert.equal(sqlOrderColumn('Appointment', 'date'), 'date');
  assert.equal(sqlOrderColumn('Patient', '-created_date'), '');
});

test('money uses one space-grouped so\'m label', () => {
  assert.equal(formatClinicMoney(176896980), "176 896 980 so'm");
  assert.equal(formatClinicMoney(-5000), "-5 000 so'm");
  assert.equal(formatClinicMoney(1000, "so'muzs"), "1 000 so'm");
});

test('a missing translation key can return the stored array instead of the raw key', () => {
  const dict = { common: { months: ['Yanvar', 'Fevral'] } };
  assert.deepEqual(lookupTranslation(dict, 'common.months', { returnObjects: true }), ['Yanvar', 'Fevral']);
  assert.equal(lookupTranslation(dict, 'consent.missingKey', undefined, 'Rozilik'), 'Rozilik');
});

test('diagnosis and prescription round-trip on a clinical entry', () => {
  const entry = createClinicalEntry({ diagnosis: 'Kariyes 16', prescription: 'Ibuprofen 200 mg', tooth: '16' });
  assert.equal(entry.diagnosis, 'Kariyes 16');
  assert.equal(entry.prescription, 'Ibuprofen 200 mg');
  assert.equal(entry.tooth, '16');
  assert.equal(displayConsentTitle({ template_id: 'implant', template_title: 'consent.templates.implant' }, 'uz'), 'Implantatsiya');
  assert.equal(displayConsentTitle({ template_id: 'general', template_title: 'Umumiy davolash' }, 'ru'), 'Umumiy davolash');
});
