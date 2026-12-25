import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { implantPlanTotal, mergeImplantLines } from './implantPlanModel.js';
import {
  assessPlanList,
  canRunImplantBackfill,
  implantBackfillVisible,
  previewImplantBackfill,
  runConfirmedBackfill,
} from './implantBackfill.js';

const patient = { id: 'p1', full_name: 'Ali Valiyev' };

function implant(overrides = {}) {
  return {
    id: 'imp-1',
    patient_id: 'p1',
    patient_name: 'Ali Valiyev',
    tooth_numbers: ['36'],
    price: 1500000,
    service_name: 'Implant',
    ...overrides,
  };
}

test('multi-tooth implant without per-tooth prices uses the price column on every tooth', () => {
  const row = implant({
    id: 'multi',
    tooth_numbers: ['11', '21'],
    price: 1500000,
    tooth_data_map: { 11: { firma: 'Osstem' }, 21: { firma: 'Osstem' } },
  });
  assert.equal(implantPlanTotal(row), 3000000);
  const preview = previewImplantBackfill([row], { plans: [], patients: [patient] });
  assert.equal(preview.ok, true);
  assert.equal(preview.rows.length, 1);
  assert.equal(preview.rows[0].amount, 3000000);
  assert.equal(preview.rows[0].debtChange, 3000000);
  assert.match(preview.rows[0].teeth, /11/);
  assert.match(preview.rows[0].teeth, /21/);
  assert.equal(preview.rows[0].planName, 'Implantlar');
  assert.equal(preview.rows[0].action, 'create');
  assert.equal(preview.rows[0].patientName, 'Ali Valiyev');
});

test('per-tooth prices are not replaced by the case price column', () => {
  const row = implant({
    id: 'split',
    tooth_numbers: ['11', '21'],
    price: 9000000,
    tooth_data_map: { 11: { price: 1000000 }, 21: { price: 2000000 } },
  });
  assert.equal(implantPlanTotal(row), 3000000);
});

test('dry-run lists skips and does not mutate the plan list', () => {
  const plans = [
    {
      id: 'linked',
      patient_id: 'p1',
      name: 'Implantlar',
      status: 'planned',
      total_price: 1000,
      services: [{ implant_id: 'done', service_name: 'Implant', tooth_number: '46', price: 1000 }],
      notes: '[implant:done]',
    },
    {
      id: 'billed',
      patient_id: 'p1',
      status: 'completed',
      services: [{ service_name: 'Implant', tooth_number: '16', price: 800000 }],
      notes: '',
    },
  ];
  const snapshot = JSON.stringify(plans);
  const preview = previewImplantBackfill([
    implant({ id: 'done', tooth_numbers: ['46'], price: 1000 }),
    implant({ id: 'billed-tooth', tooth_numbers: ['16'], price: 800000 }),
    implant({ id: 'free', tooth_numbers: ['36'], price: 0 }),
    implant({ id: 'locked', patient_id: 'patient-y2ii8ynf2', price: 500000 }),
    implant({
      id: 'hidden',
      price: 500000,
      audit_log: [{ date: '2026-12-01T00:00:00.000Z', user: 'Owner', action: 'plan_dismiss' }],
    }),
    implant({ id: 'stub', needs_fill: true, price: 500000 }),
    implant({ id: 'bad', lifecycle_status: 'failure', price: 500000 }),
    implant({ id: 'new', tooth_numbers: ['26'], price: 1200000 }),
    { id: 'demo', patient_id: 'p1', patient_name: 'Test Bemor', tooth_numbers: ['18'], price: 999, service_name: 'Implant' },
  ], { plans, patients: [patient], optedOutIds: new Set(['opt']) });
  assert.equal(JSON.stringify(plans), snapshot);
  assert.equal(preview.rows.map((row) => row.implantId).join(','), 'new');
  const reasons = Object.fromEntries(preview.skipped.map((row) => [row.implantId, row.reason]));
  assert.equal(reasons.done, 'already_linked');
  assert.equal(reasons['billed-tooth'], 'billed_elsewhere');
  assert.equal(reasons.free, 'zero_price');
  assert.equal(reasons.locked, 'locked_patient');
  assert.equal(reasons.hidden, 'dismissed');
  assert.equal(reasons.stub, 'incomplete');
  assert.equal(reasons.bad, 'failure');
  assert.equal(preview.rows.some((row) => row.implantId === 'demo'), false);
  assert.equal(preview.skipped.some((row) => row.implantId === 'demo'), false);

  const opted = previewImplantBackfill([
    implant({ id: 'opt', price: 400000 }),
  ], { plans: [], patients: [patient], optedOutIds: new Set(['opt']) });
  assert.equal(opted.rows.length, 0);
  assert.equal(opted.skipped[0].reason, 'dismissed');
});

test('an open implant plan is extended, then a second dry-run finds nothing to create', () => {
  const host = {
    id: 'host',
    patient_id: 'p1',
    name: 'Implantlar',
    status: 'planned',
    total_price: 500000,
    tooth_number: '46',
    services: [{ implant_id: 'old', service_name: 'Implant', tooth_number: '46', price: 500000 }],
    notes: '[implant:old]',
    created_date: '2026-01-01',
  };
  const row = implant({ id: 'add', tooth_numbers: ['36'], price: 1000000 });
  const extra = implant({ id: 'crown', tooth_numbers: ['36'], price: 400000, service_name: 'Karonka' });
  const first = previewImplantBackfill([row, extra], { plans: [host], patients: [patient] });
  assert.deepEqual(first.rows.map((item) => item.action), ['extend', 'extend']);
  assert.equal(first.rows[0].planId, 'host');
  assert.equal(first.rows[0].planName, 'Implantlar');
  assert.equal(first.rows[0].amount, 1000000);
  assert.equal(first.rows[0].debtChange, 1000000);
  const second = previewImplantBackfill([row, extra], { plans: first.plansAfter, patients: [patient] });
  assert.equal(second.rows.length, 0);
  assert.equal(second.skipped.filter((item) => item.reason === 'already_linked').length, 2);
});

test('a failed or truncated plan list aborts and a non-owner cannot write', async () => {
  assert.equal(assessPlanList(null).error, 'failed');
  assert.equal(assessPlanList(undefined).error, 'failed');
  assert.equal(assessPlanList([]).ok, true);
  const full = Array.from({ length: 3000 }, (_, index) => ({ id: `plan-${index}`, services: [] }));
  assert.equal(assessPlanList(full).error, 'truncated');
  const blocked = previewImplantBackfill([implant()], { plans: full });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.rows.length, 0);

  let writes = 0;
  const failed = await runConfirmedBackfill({
    actor: { role: 'owner' },
    implants: [implant()],
    loadPlans: async () => ({ ok: false, error: 'failed' }),
    syncImplant: async () => { writes += 1; return { action: 'created', total: 1 }; },
  });
  assert.equal(failed.ok, false);
  assert.equal(failed.wrote, false);
  assert.equal(writes, 0);

  const truncated = await runConfirmedBackfill({
    actor: { role: 'admin' },
    implants: [implant()],
    loadPlans: async () => ({ ok: true, plans: full }),
    syncImplant: async () => { writes += 1; return { action: 'created', total: 1 }; },
  });
  assert.equal(truncated.ok, false);
  assert.equal(truncated.error, 'truncated');
  assert.equal(writes, 0);

  let loads = 0;
  for (const role of ['doctor', 'receptionist', 'nurse', '']) {
    const denied = await runConfirmedBackfill({
      actor: { role },
      implants: [implant()],
      loadPlans: async () => { loads += 1; return { ok: true, plans: [] }; },
      syncImplant: async () => { writes += 1; return { action: 'created' }; },
    });
    assert.equal(denied.error, 'forbidden', role);
  }
  const anonymous = await runConfirmedBackfill({
    actor: null,
    implants: [implant()],
    loadPlans: async () => { loads += 1; return { ok: true, plans: [] }; },
    syncImplant: async () => { writes += 1; },
  });
  assert.equal(anonymous.error, 'forbidden');
  assert.equal(writes, 0);
  assert.equal(loads, 0);

  const owner = await runConfirmedBackfill({
    actor: { role: 'owner' },
    implants: [implant({ id: 'keep' }), implant({ id: 'skip', tooth_numbers: ['37'] })],
    patients: [patient],
    selectedIds: ['keep'],
    loadPlans: async () => ({ ok: true, plans: [] }),
    syncImplant: async (item) => {
      writes += 1;
      assert.equal(item.id, 'keep');
      return { action: 'created', total: 1500000 };
    },
  });
  assert.equal(owner.ok, true);
  assert.equal(writes, 1);
  assert.equal(owner.results[0].ok, true);

  assert.equal(canRunImplantBackfill({ role: 'owner' }), true);
  assert.equal(canRunImplantBackfill({ role: 'admin' }), true);
  assert.equal(canRunImplantBackfill({ role: 'doctor' }), false);
  assert.equal(implantBackfillVisible({ role: 'owner' }, true), true);
  assert.equal(implantBackfillVisible({ role: 'admin' }, true), true);
  assert.equal(implantBackfillVisible({ role: 'doctor' }, true), false);
  assert.equal(implantBackfillVisible({ role: 'owner' }, false), false);
});

test('implant pages do not backfill while they are only being viewed', () => {
  for (const file of ['Implants.jsx', 'MobileImplants.jsx', 'ImplantDetail.jsx', 'PatientProfile.jsx']) {
    const source = readFileSync(new URL(`../pages/${file}`, import.meta.url), 'utf8');
    assert.equal(source.includes('backfillImplantPlans('), false, file);
  }
  const panel = readFileSync(new URL('../components/implants/ImplantBackfillPanel.jsx', import.meta.url), 'utf8');
  assert.equal(panel.includes('implantBackfillVisible'), true);
  assert.equal(panel.includes('executeConfirmedBackfill'), true);
  assert.equal(panel.includes('common.cancel'), true);
  assert.equal(panel.includes('remaining.implants.backfill.needsReview'), true);
});

test('legacy copied tooth_numbers are one tooth, and a tooth already on the plan is skipped', () => {
  const malika = { id: 'patient-hip5icujg', full_name: 'Malika Murodova' };
  const plan = {
    id: 'treatmentplan-z6peqk0jn',
    patient_id: 'patient-hip5icujg',
    name: 'Implantlar',
    status: 'planned',
    total_price: 6000000,
    tooth_number: '25, 26, 27, 36',
    services: ['25', '26', '27', '36'].map((tooth) => ({
      implant_id: 'implant-ug4uww3kt',
      service_name: 'Implant',
      tooth_number: tooth,
      price: 1500000,
      status: 'planned',
    })),
    notes: '[implant:implant-ug4uww3kt]',
  };
  const legacyNumbers = ['ur5', 'lr6', 'll5', 'll6'];
  const records = [
    { id: 'implant-prefbucx2', tooth_number: '15', tooth_numbers: legacyNumbers },
    { id: 'dj7o8cktd', tooth_number: '35', tooth_numbers: [...legacyNumbers, '35'] },
    { id: 'zjsvaorew', tooth_number: '36', tooth_numbers: legacyNumbers },
    { id: 'yd9177zby', tooth_number: '46', tooth_numbers: legacyNumbers },
  ].map((row) => ({
    ...row,
    patient_id: 'patient-hip5icujg',
    patient_name: 'Malika Murodova',
    price: 1500000,
    tooth_data_map: {},
    service_name: 'Implant',
  }));

  for (const row of records) {
    assert.equal(implantPlanTotal(row), 1500000, row.id);
  }

  const preview = previewImplantBackfill(records, { plans: [plan], patients: [malika] });
  assert.equal(preview.rows.length, 0);
  assert.equal(preview.amount, 0);
  assert.deepEqual(preview.review.map((row) => row.teeth).sort(), ['15', '35', '46']);
  for (const row of preview.review) {
    assert.equal(row.amount, 1500000);
    assert.equal(row.reason, 'needs_review');
  }
  const skipped36 = preview.skipped.find((row) => row.implantId === 'zjsvaorew');
  assert.equal(skipped36.reason, 'billed_elsewhere');
  assert.equal(preview.review.some((row) => row.teeth === '36'), false);

  const merged = mergeImplantLines(plan.services, [
    { implant_id: 'zjsvaorew', implant_row_id: 'primary-36', service_name: 'Implant', tooth_number: '36', price: 1500000 },
    { implant_id: 'implant-prefbucx2', implant_row_id: 'primary-15', service_name: 'Implant', tooth_number: '15', price: 1500000 },
  ], 'implant-prefbucx2');
  assert.equal(merged.some((row) => row.tooth_number === '36' && row.implant_id !== 'implant-ug4uww3kt'), false);
  assert.equal(merged.some((row) => row.tooth_number === '15'), true);
});
