import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { BRANCH_SCOPED_ENTITIES, BRANCH_SCOPED_TABLES } from './branchScope.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('every scoped entity maps to a table whose migration adds branch_id', () => {
  const sql = readdirSync(path.join(root, 'supabase/migrations'))
    .filter((name) => name.endsWith('.sql'))
    .map((name) => readFileSync(path.join(root, 'supabase/migrations', name), 'utf8'))
    .join('\n');
  const client = readFileSync(path.join(root, 'src/api/base44Client.jsx'), 'utf8');
  const mapping = client.slice(client.indexOf('_getTableName() {'), client.indexOf('async _seedDefaultServices'));
  assert.ok(mapping.includes('Patient'));
  for (const entity of BRANCH_SCOPED_ENTITIES) {
    const table = BRANCH_SCOPED_TABLES[entity];
    assert.equal(typeof table, 'string', entity);
    assert.match(mapping, new RegExp(`'${entity}':\\s*'${table}'`));
    assert.match(sql, new RegExp(`alter table public\\.${table} add column if not exists branch_id`));
  }
  for (const table of ['users', 'xrays', 'tooth_records', 'services']) {
    assert.equal(Object.values(BRANCH_SCOPED_TABLES).includes(table), false);
  }
});
