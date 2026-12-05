import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  addBranch,
  branchesAllowed,
  loadBranches,
  mergeBranchLists,
  resolveActiveBranch,
} from './clinicBranches.js';

function memoryStorage(seed = {}) {
  const data = { ...seed };
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => { data[key] = String(value); },
    removeItem: (key) => { delete data[key]; },
  };
}

test('branches are premium only', () => {
  assert.equal(branchesAllowed('premium'), true);
  assert.equal(branchesAllowed('premium', 'admin'), true);
  assert.equal(branchesAllowed('premium', 'doctor'), false);
  assert.equal(branchesAllowed('pro'), false);
  assert.equal(branchesAllowed('basic'), false);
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
