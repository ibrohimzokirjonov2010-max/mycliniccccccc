import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  addBranch,
  branchDraftErrors,
  branchSaveErrorCode,
  branchSwitcherAllowed,
  branchesAllowed,
  loadBranches,
  mergeBranchLists,
  normalizeBranchPhone,
  rememberCreatedBranch,
  resolveActiveBranch,
  writeStoredBranches,
} from './clinicBranches.js';

function memoryStorage(seed = {}) {
  const data = { ...seed };
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => { data[key] = String(value); },
    removeItem: (key) => { delete data[key]; },
  };
}

test('branches are premium admin or owner only', () => {
  assert.equal(branchesAllowed('premium', 'admin'), true);
  assert.equal(branchesAllowed('premium', 'owner'), true);
  assert.equal(branchesAllowed('premium', 'Owner'), true);
  assert.equal(branchesAllowed('premium'), false);
  assert.equal(branchesAllowed('premium', 'doctor'), false);
  assert.equal(branchesAllowed('pro'), false);
  assert.equal(branchesAllowed('basic'), false);
  assert.equal(branchesAllowed('premium', 'receptionist'), false);
  assert.equal(branchesAllowed('pro', 'admin'), false);
  assert.equal(branchesAllowed('basic', 'owner'), false);
  assert.equal(branchSwitcherAllowed('premium', 'receptionist'), true);
  assert.equal(branchSwitcherAllowed('premium', 'doctor'), false);
  assert.equal(branchSwitcherAllowed('pro', 'admin'), false);
  const plan = readFileSync(new URL('./planAccess.js', import.meta.url), 'utf8');
  assert.match(plan, /premium:\s*\[\.\.\.PRO_FEATURES,\s*'branches'\]/);
  const basicBlock = plan.slice(plan.indexOf('const BASIC_FEATURES'), plan.indexOf('const PRO_FEATURES'));
  const proBlock = plan.slice(plan.indexOf('const PRO_FEATURES'), plan.indexOf('export const PLAN_FEATURES'));
  assert.equal(basicBlock.includes("'patients'"), true);
  assert.equal(basicBlock.includes("'branches'"), false);
  assert.equal(proBlock.includes("'branches'"), false);
  assert.equal(proBlock.includes("'leads'"), true);
});

test('branch list keeps one primary and switches by id', () => {
  const clinic = { id: 'clinic-1', name: 'Shifo', address: 'Yunusobod', phone: '+998901112233' };
  const seeded = mergeBranchLists([[], []]);
  assert.equal(seeded.length, 0);
  const first = addBranch([], { name: 'Asosiy', address: 'Yunusobod' }, clinic.id);
  const both = addBranch(first, { name: 'Chilonzor' }, clinic.id);
  assert.equal(both.length, 2);
  assert.equal(both.filter((row) => row.is_primary).length, 1);
  assert.equal(resolveActiveBranch(both, both[1].id).name, both[1].name);
  assert.equal(resolveActiveBranch(both, 'missing').is_primary, true);
});

test('the first real branch is primary when only the clinic placeholder exists', () => {
  const placeholder = [{ id: 'primary-clinic-1', name: 'Shifo', address: 'Yunusobod', phone: '', is_primary: true }];
  const next = addBranch(placeholder, { name: 'Chilonzor', address: 'Chilonzor 5' }, 'clinic-1');
  const created = next.find((row) => row.name === 'Chilonzor');
  assert.equal(created.is_primary, true);
  assert.equal(next.filter((row) => row.is_primary && !String(row.id).startsWith('primary-')).length, 1);
  const third = addBranch(next, { name: 'Yunusobod', address: 'A' }, 'clinic-1');
  assert.equal(third.find((row) => row.name === 'Yunusobod').is_primary, false);
});

test('a saved branch list drops local ghost rows and keeps the server row', async () => {
  const storage = memoryStorage();
  writeStoredBranches(storage, 'clinic-9', [
    { id: 'local-ghost', name: 'Ghost', address: 'Eski', phone: '', is_primary: false },
    { id: 'primary-clinic-9', name: 'Placeholder', address: '', phone: '', is_primary: true },
  ]);
  const loaded = await loadBranches({
    clinic: { id: 'clinic-9', name: 'Avicenna', address: 'Chilonzor' },
    storage,
    fetchRows: async () => [{ id: '5', clinic_id: 'clinic-9', name: 'Real', address: 'A', phone: '', is_primary: true }],
  });
  assert.equal(loaded.missingTable, false);
  assert.deepEqual(loaded.branches.map((row) => row.id), ['5']);
});

test('branch create requires name and address and a +998 phone', () => {
  assert.equal(normalizeBranchPhone('+998 90 111 22 33'), '+998901112233');
  assert.equal(normalizeBranchPhone('901112233'), '+998901112233');
  assert.equal(normalizeBranchPhone(''), '');
  const missing = branchDraftErrors({ name: '  ', address: '', phone: 'abc' });
  assert.equal(missing.name, 'name');
  assert.equal(missing.address, 'address');
  assert.equal(missing.phone, 'phone');
  const ok = branchDraftErrors({ name: 'Chilonzor', address: '5-uy', phone: '+998 90 111 22 33' });
  assert.deepEqual(ok, {});
  const taken = branchDraftErrors(
    { name: 'chilonzor', address: '5-uy', phone: '' },
    { branches: [{ id: '4', name: 'Chilonzor' }] },
  );
  assert.equal(taken.name, 'duplicate');
  assert.equal(branchSaveErrorCode({ code: '42501', message: 'new row violates row-level security policy' }), 'rejected');
  assert.equal(branchSaveErrorCode({ code: '23505', message: 'duplicate key value' }), 'duplicate');
});

test('creating a branch switches the active id', () => {
  const storage = memoryStorage();
  assert.equal(rememberCreatedBranch(storage, { id: 18, isPrimary: true }), '18');
  assert.equal(storage.getItem('clinic_branch_id'), '18');
  assert.equal(storage.getItem('clinic_primary_branch_id'), '18');
  rememberCreatedBranch(storage, { id: 19, isPrimary: false });
  assert.equal(storage.getItem('clinic_branch_id'), '19');
  assert.equal(storage.getItem('clinic_primary_branch_id'), '18');
});

test('a missing branches table falls back to this browser and the clinic address', async () => {
  const storage = memoryStorage();
  const clinic = { id: 'clinic-9', name: 'Avicenna', address: 'Chilonzor' };
  const loaded = await loadBranches({
    clinic,
    storage,
    fetchRows: async () => {
      const error = new Error('relation "public.clinic_branches" does not exist');
      error.code = '42P01';
      throw error;
    },
  });
  assert.equal(loaded.missingTable, true);
  assert.equal(loaded.branches[0].name, 'Avicenna');
  assert.equal(loaded.branches[0].address, 'Chilonzor');
  assert.equal(loaded.branches[0].is_primary, true);
});
