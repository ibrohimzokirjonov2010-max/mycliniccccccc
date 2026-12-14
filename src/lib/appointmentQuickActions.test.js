import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStatusOptimistic,
  mayOfferPayment,
  nextStageActions,
  stageBadgeLabel,
  statusCorrections,
} from './appointmentQuickActions.js';

const ids = (status, options) => nextStageActions(status, options).map((action) => action.id);
const statuses = (status, options) => nextStageActions(status, options).map((action) => action.status).filter(Boolean);

test('scheduled stage offers Keldi and Kelmadi only', () => {
  assert.deepEqual(ids('Scheduled'), ['arrived', 'no_show']);
  assert.deepEqual(statuses('Scheduled'), ['Waiting', 'No-Show']);
  assert.equal(stageBadgeLabel('Scheduled'), 'Kutilmoqda');
  assert.equal(stageBadgeLabel('keldi'), 'Keldi');
});

test('arrived stage offers Qabulga olish and Kelmadi', () => {
  assert.deepEqual(ids('Waiting'), ['start', 'no_show']);
  assert.deepEqual(statuses('Waiting'), ['In Progress', 'No-Show']);
});

test('in-progress hides payment unless the role may open it', () => {
  assert.deepEqual(ids('In Progress', { canPay: false }), ['treat', 'done']);
  assert.deepEqual(ids('In Progress', { canPay: true }), ['treat', 'pay', 'done']);
  assert.equal(nextStageActions('In Progress', { canPay: true }).find((a) => a.id === 'done').status, 'Completed');
});

test('completed and no-show reuse pay and rebook', () => {
  assert.deepEqual(ids('Completed', { canPay: true }), ['pay', 'rebook']);
  assert.deepEqual(ids('Completed', { canPay: false }), ['rebook']);
  assert.deepEqual(ids('No-Show', { canPay: true }), ['rebook']);
  assert.deepEqual(ids('No-Show', { hasPatient: false }), []);
  assert.deepEqual(ids('In Progress', { hasPatient: false, canPay: true }), ['done']);
});

test('cancelled has no next step and is not a new status', () => {
  assert.deepEqual(nextStageActions('Cancelled'), []);
  assert.ok(!statusCorrections('Scheduled').some((row) => row.status === 'Cancelled'));
});

test('optimistic reducer swaps one row and can roll it back', () => {
  const rows = [{ id: 'a', status: 'Scheduled' }, { id: 'b', status: 'Waiting' }];
  const next = applyStatusOptimistic(rows, 'a', 'Waiting');
  assert.equal(next[0].status, 'Waiting');
  assert.equal(next[1].status, 'Waiting');
  assert.equal(rows[0].status, 'Scheduled');
  const rolled = applyStatusOptimistic(next, 'a', 'Scheduled');
  assert.equal(rolled[0].status, 'Scheduled');
});

test('payment visibility matches the doctor nav gate', () => {
  assert.equal(mayOfferPayment(null), false);
  assert.equal(mayOfferPayment({ role: 'doctor', id: 'd1' }), false);
  assert.equal(mayOfferPayment({ role: 'doctor', id: 'd1', page_access: { payments: true } }), true);
  assert.equal(mayOfferPayment({ role: 'doctor', id: 'd1', page_access: { payments: false } }), false);
  assert.equal(mayOfferPayment({ role: 'admin', id: 'a1' }), true);
});
