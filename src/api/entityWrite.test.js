import assert from 'node:assert/strict';
import test from 'node:test';
import { entityWriteMessage, rejectPostgrestError, requiredFieldErrors } from './entityWrite.js';
import { NETWORK_FAILURE_MESSAGE } from '../lib/patientSave.js';

test('a PGRST204 error is thrown and is not turned into a successful save', () => {
  const error = rejectPostgrestError({
    code: 'PGRST204',
    message: "Could not find the 'notes' column of 'technicians' in the schema cache",
  });
  assert.equal(error.code, 'PGRST204');
  assert.equal(error.column, 'notes');
  assert.match(entityWriteMessage('create', error), /Saqlanmadi/);
  assert.match(entityWriteMessage('create', error), /notes/);
  assert.doesNotMatch(entityWriteMessage('create', null), /Saqlanmadi/);

  let thrown = null;
  try {
    throw error;
  } catch (err) {
    thrown = err;
  }
  assert.equal(thrown, error);
  assert.equal(thrown.column, 'notes');
});

test('permission denied and a blank required field stay visible', () => {
  const denied = rejectPostgrestError({
    code: '42501',
    message: 'permission denied for table appointments',
  });
  assert.match(entityWriteMessage('update', denied), /ruxsat yo'q/);
  const fields = requiredFieldErrors({ name: '   ', patient_id: '', recall_date: '2026-12-07' });
  assert.equal(fields.name, "To'ldirish shart");
  assert.equal(fields.patient_id, "To'ldirish shart");
  assert.equal(fields.recall_date, undefined);
  assert.equal(entityWriteMessage('create', new TypeError('Failed to fetch')), NETWORK_FAILURE_MESSAGE);
  assert.equal(entityWriteMessage('create', { message: 'TypeError: Failed to fetch' }), NETWORK_FAILURE_MESSAGE);
});

test('a failed notes pre-read prefixes the save toast once', () => {
  const unread = Object.assign(new Error("mavjud yozuv o'qilmadi"), { code: 'preread_failed' });
  const toast = entityWriteMessage('update', unread);
  assert.equal(toast, "Saqlanmadi: mavjud yozuv o'qilmadi");
  assert.equal(toast.match(/Saqlanmadi/g)?.length, 1);

  const alreadyPrefixed = Object.assign(new Error("Saqlanmadi: mavjud yozuv o'qilmadi"), { code: 'preread_failed' });
  assert.equal(entityWriteMessage('update', alreadyPrefixed), "Saqlanmadi: mavjud yozuv o'qilmadi");
});
