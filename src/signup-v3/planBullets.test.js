import assert from 'node:assert/strict';
import test from 'node:test';
import { PLAN_FEATURES } from '../lib/planAccess.js';
import { GATED_FEATURE_LABELS, gatedPlanBullets } from './planBullets.js';
import { PLANS } from './validate.js';

test('plan bullets are only features the tariff actually gates', () => {
  assert.deepEqual(Object.keys(GATED_FEATURE_LABELS).sort(), Object.keys({
    ...Object.fromEntries(PLAN_FEATURES.premium.map((feature) => [feature, true])),
  }).sort());
  assert.deepEqual(gatedPlanBullets('basic'), PLAN_FEATURES.basic.map((feature) => GATED_FEATURE_LABELS[feature]));
  const proOnly = PLAN_FEATURES.pro.filter((feature) => !PLAN_FEATURES.basic.includes(feature));
  assert.deepEqual(gatedPlanBullets('pro'), proOnly.map((feature) => GATED_FEATURE_LABELS[feature]));
  assert.deepEqual(gatedPlanBullets('premium'), ['Filiallar']);
  assert.equal(gatedPlanBullets('pro').includes('Filiallar'), false);
  assert.equal(gatedPlanBullets('basic').includes('Hisobotlar'), false);
});

test('signup prices stay Basic 99 000, Pro 189 000, Premium 349 000', () => {
  assert.deepEqual(PLANS.map((plan) => [plan.id, plan.price, !!plan.popular]), [
    ['basic', 99000, false],
    ['pro', 189000, true],
    ['premium', 349000, false],
  ]);
});
