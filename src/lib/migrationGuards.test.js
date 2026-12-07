import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const migrations = path.join(root, 'supabase/migrations');

function readMigration(name) {
  return fs.readFileSync(path.join(migrations, name), 'utf8');
}

test('the unapplied logo redaction is gone and v2 skips clinics with no secret', () => {
  const names = fs.readdirSync(migrations);
  assert.equal(names.includes('20261207330000_clinic_secret_redaction.sql'), false);
  const sql = readMigration('20261207600000_clinic_secret_redaction_v2.sql');
  assert.match(sql, /get_clinic_by_webhook_key\(key text\)/);
  assert.match(sql, /get_clinic_secret\(clinic_id text\)/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public.get_clinic_secret\(text\) TO service_role/);
  assert.match(sql, /REVOKE ALL ON TABLE crm_private.clinic_secrets FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(sql, /IF api_key IS NULL/);
  assert.match(sql, /CONTINUE/);
  assert.doesNotMatch(sql, /redact_clinic_logo/);
});

test('lead phones accept E.164 for every source and still reject short garbage', () => {
  const sql = readMigration('20261207610000_lead_phone_e164.sql');
  assert.match(sql, /length\(digits\) BETWEEN 8 AND 15/);
  assert.match(sql, /lead phone must be E\.164/);
  assert.match(sql, /every source/);
  assert.doesNotMatch(sql, /NEW\.source/);
  assert.doesNotMatch(sql, /must be a \+998 number/);
});

test('the schedule guard uses Asia/Tashkent and does not treat midnight UTC as 05:00', () => {
  const sql = readMigration('20261207620000_appointment_tashkent_wall.sql');
  assert.match(sql, /Asia\/Tashkent/);
  assert.match(sql, /00:00:00/);
  assert.match(sql, /appointment_wall_clock\(NEW\.date::timestamptz, NEW\.time::text\)/);
  assert.doesNotMatch(sql, /NEW\.date::text/);
});

test('the clinic-hours guard still uses the Tashkent wall clock and a 09:00–18:00 default', () => {
  const sql = readMigration('20261207700000_clinic_hours_guard.sql');
  assert.match(sql, /appointment_wall_clock\(NEW\.date::timestamptz, NEW\.time::text\)/);
  assert.match(sql, /clinic_schedule_problem/);
  assert.match(sql, /start_h integer := 9/);
  assert.match(sql, /end_h integer := 18/);
  assert.match(sql, /IF dow = 0 THEN/);
  const rollback = fs.readFileSync(path.join(root, 'supabase/rollbacks/20261207700000_clinic_hours_guard_rollback.sql'), 'utf8');
  assert.match(rollback, /DROP FUNCTION IF EXISTS crm_private.clinic_schedule_problem/);
  assert.match(rollback, /appointment_wall_clock/);
});

test('history repair maps the eight applied files and is not a migration', () => {
  const doc = fs.readFileSync(path.join(root, 'supabase/MIGRATION_HISTORY_REPAIR.md'), 'utf8');
  const pairs = [
    ['20261207100000', '20261207143111'],
    ['20261207100100', '20261207143119'],
    ['20261207100200', '20261207143124'],
    ['20261207200000', '20261207143130'],
    ['20261207310000', '20261207143136'],
    ['20261207320000', '20261207143142'],
    ['20261207410000', '20261207143147'],
    ['20261207500000', '20261207143153'],
  ];
  for (const [fileVersion, recorded] of pairs) {
    assert.match(doc, new RegExp(fileVersion));
    assert.match(doc, new RegExp(recorded));
  }
  assert.match(doc, /migration repair --linked --status applied/);
  assert.match(doc, /migration repair --linked --status reverted/);
  assert.equal(fs.existsSync(path.join(migrations, 'MIGRATION_HISTORY_REPAIR.md')), false);
});
