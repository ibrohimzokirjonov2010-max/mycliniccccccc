import assert from 'node:assert/strict';
import test from 'node:test';
import { PLAN_FEATURES } from '../lib/planAccess.js';
import { GATED_FEATURE_LABELS, gatedPlanBullets, planBulletWindow, togglePlanDetails } from './planBullets.js';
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

test('a plan shows 3 bullets until it is expanded, and the toggle does not change selection', () => {
  const basic = gatedPlanBullets('basic');
  const closed = planBulletWindow(basic, false);
  assert.equal(closed.canToggle, true);
  assert.equal(closed.hiddenCount, basic.length - 3);
  assert.deepEqual(closed.shown, basic.slice(0, 3));
  assert.deepEqual(planBulletWindow(basic, true).shown, basic);

  const pro = gatedPlanBullets('pro');
  assert.deepEqual(planBulletWindow(pro, false).shown, pro.slice(0, 3));
  assert.equal(planBulletWindow(pro, false).hiddenCount, pro.length - 3);

  const premium = planBulletWindow(gatedPlanBullets('premium'), false);
  assert.equal(premium.canToggle, false);
  assert.equal(premium.hiddenCount, 0);
  assert.deepEqual(premium.shown, ['Filiallar']);

  let selected = 'basic';
  const event = {
    stopped: false,
    stopPropagation() { this.stopped = true; },
  };
  let open = {};
  togglePlanDetails(event, 'pro', (update) => { open = update(open); });
  assert.equal(event.stopped, true);
  assert.equal(open.pro, true);
  assert.equal(selected, 'basic');
  togglePlanDetails(event, 'pro', (update) => { open = update(open); });
  assert.equal(open.pro, false);
  assert.equal(selected, 'basic');
});

test('signup prices stay Basic 99 000, Pro 189 000, Premium 349 000', () => {
  assert.deepEqual(PLANS.map((plan) => [plan.id, plan.price, !!plan.popular]), [
    ['basic', 99000, false],
    ['pro', 189000, true],
    ['premium', 349000, false],
  ]);
});
