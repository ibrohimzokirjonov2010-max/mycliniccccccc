import assert from 'node:assert/strict';
import test from 'node:test';
import { planAdvanceDecision, withTimeout } from './wizardPlanAdvance.js';

test('a wizard with no plan finishes without an invoice', () => {
  assert.deepEqual(planAdvanceDecision({ serviceCount: 0, price: 0 }), { createPlan: false, step: 3 });
  assert.deepEqual(planAdvanceDecision({ serviceCount: 2, price: 0 }), { createPlan: false, step: 3 });
  assert.deepEqual(planAdvanceDecision({ serviceCount: 1, price: 150000 }), { createPlan: true, step: 4 });
});

test('a hung save rejects instead of spinning', async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 20, 'Reja'), /vaqti tugadi/);
});
