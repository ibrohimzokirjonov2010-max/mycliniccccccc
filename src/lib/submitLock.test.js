import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSubmitLock } from './submitLock.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('submit lock allows only one in-flight treatment plan create', async () => {
  const lock = createSubmitLock();
  assert.equal(lock.tryAcquire(), true);
  assert.equal(lock.tryAcquire(), false);
  lock.release();
  assert.equal(lock.tryAcquire(), true);
});

test('treatment plan create paths take the submit lock before inserting a row', () => {
  const modal = read('../components/treatments/TreatmentPlanModal.jsx');
  const wizard = read('../components/patients/NewPatientFlow.jsx');
  const mobile = read('../pages/MobileTreatmentPlansV2.jsx');
  const chart = read('../components/patients/ToothChartCard.jsx');
  assert.match(modal, /saveLockRef\.current\.tryAcquire\(\)/);
  assert.match(modal, /TreatmentPlan\.create/);
  assert.match(wizard, /planSaveLockRef\.current\.tryAcquire\(\)/);
  assert.match(mobile, /saveLockRef\.current\.tryAcquire\(\)/);
  assert.match(chart, /planSaveLockRef\.current\.tryAcquire\(\)/);
});
