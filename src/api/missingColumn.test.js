import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dropMissingWriteColumn, selectWithoutMissingColumn } from './missingColumn.js';

const ADDRESS_42703 = { code: '42703', message: 'column clinics.address does not exist' };
const ADDRESS_PGRST = {
  code: 'PGRST204',
  message: "Could not find the 'address' column of 'clinics' in the schema cache",
};

test('clinic returning select drops address when the column is absent', () => {
  const columns = ['id', 'name', 'logo', 'expires_at', 'status', 'created_at', 'monthly_fee', 'last_payment_date', 'plan', 'address'];
  const record = { id: 'c1', name: 'Shifo', logo: '[EXT]{"address":"Yunusobod"}[/EXT]' };
  const dropped = dropMissingWriteColumn(record, columns, ADDRESS_42703);
  assert.equal(dropped.column, 'address');
  assert.equal(dropped.columns.includes('address'), false);
  assert.equal(dropped.record.name, 'Shifo');
  assert.equal(dropped.record.logo, record.logo);
  assert.equal(selectWithoutMissingColumn(dropped.columns, ADDRESS_42703), null);
});

test('clinic write removes address from the body and the returning select together', () => {
  const dropped = dropMissingWriteColumn(
    { name: 'Shifo', address: 'Yunusobod' },
    ['id', 'name', 'address'],
    ADDRESS_PGRST,
  );
  assert.deepEqual(dropped.columns, ['id', 'name']);
  assert.equal('address' in dropped.record, false);
  assert.equal(dropped.record.name, 'Shifo');
});

test('telegram clinic lookup can retry the same select list without address', async () => {
  const seen = [];
  let columns = ['id', 'name', 'logo', 'address'];
  let row = null;
  for (let attempt = 0; attempt < 6 && columns.length; attempt++) {
    seen.push(columns.join(','));
    if (columns.includes('address')) {
      const next = selectWithoutMissingColumn(columns, ADDRESS_42703);
      assert.ok(next);
      columns = next;
      continue;
    }
    row = { id: 'c1', name: 'Shifo' };
    break;
  }
  assert.equal(row.name, 'Shifo');
  assert.deepEqual(seen, ['id,name,logo,address', 'id,name,logo']);
});

test('clinic save and telegram lookup both narrow a missing address column', () => {
  const client = fs.readFileSync(new URL('./supabaseClient.js', import.meta.url), 'utf8');
  const telegram = fs.readFileSync(new URL('../lib/telegramReminderService.js', import.meta.url), 'utf8');
  assert.equal((client.match(/dropMissingWriteColumn\(record, selectCols, error\)/g) || []).length, 2);
  assert.match(telegram, /selectWithoutMissingColumn\(columns, body\)/);
});
