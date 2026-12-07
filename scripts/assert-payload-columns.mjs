/**
 * Columns sent by technician, recall, implant, and tooth-record saves must
 * exist in the baseline schema or in supabase/migrations. A new payload key
 * without a column is how PGRST204 comes back.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENTITY_WRITE_COLUMNS } from '../src/api/entityWriteColumns.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const baseline = JSON.parse(fs.readFileSync(path.join(root, 'scripts/schema-baseline.json'), 'utf8'));
const tableOf = {
  Technician: 'technicians',
  Recall: 'recalls',
  Implant: 'implants',
  ToothRecord: 'tooth_records',
};

function columnsFromMigrations() {
  const dir = path.join(root, 'supabase/migrations');
  const found = { technicians: new Set(), recalls: new Set(), implants: new Set(), tooth_records: new Set() };
  const files = fs.readdirSync(dir).filter((name) => name.endsWith('.sql'));
  for (const name of files) {
    const sql = fs.readFileSync(path.join(dir, name), 'utf8');
    const blocks = sql.split(/alter\s+table\s+public\.(\w+)/i);
    for (let i = 1; i < blocks.length; i += 2) {
      const table = blocks[i];
      const body = blocks[i + 1] || '';
      if (!found[table]) continue;
      const stop = body.search(/;\s*(?:comment|grant|create|notify|alter|do\b)/i);
      const chunk = stop === -1 ? body : body.slice(0, stop);
      for (const match of chunk.matchAll(/add\s+column\s+(?:if\s+not\s+exists\s+)?([a-z_][a-z0-9_]*)/gi)) {
        found[table].add(match[1]);
      }
    }
  }
  return found;
}

const added = columnsFromMigrations();
const missing = [];
for (const [entity, columns] of Object.entries(ENTITY_WRITE_COLUMNS)) {
  const table = tableOf[entity];
  const known = new Set([...(baseline[table] || []), ...added[table]]);
  for (const column of columns) {
    if (!known.has(column)) missing.push(`${table}.${column}`);
  }
}

assert.deepEqual(missing, [], `payload columns missing from schema:\n${missing.join('\n')}`);

for (const column of ['notes']) {
  assert.ok(added.technicians.has(column), `technicians.${column} must be added in a migration`);
}
for (const column of ['doctor_id', 'phone', 'reason', 'recall_rule', 'recall_time', 'send_sms', 'send_telegram', 'start_date', 'telegram_chat_id', 'treatment_type']) {
  assert.ok(added.recalls.has(column), `recalls.${column} must be added in a migration`);
}
for (const column of ['extra_service_prices', 'factura', 'hizmat_turi']) {
  assert.ok(added.implants.has(column), `implants.${column} must be added in a migration`);
}
assert.ok(added.tooth_records.has('doctor'), 'tooth_records.doctor must be added in a migration');
assert.equal(ENTITY_WRITE_COLUMNS.Implant.includes('narxi'), false, 'narxi is not a column');

console.log('payload columns match the migration schema');
