# Migration history repair

Do not run this from an agent, and do not run it against production until a person chooses to. Nothing in this file was executed when it was written.

`supabase db push` treats the filename timestamp as the migration version. On project `zvyggjldzkxwufpnaatr` these eight files are already applied, but `supabase_migrations.schema_migrations` recorded the CLI clock instead of the filename. A later push would run the SQL again.

| Filename version (local file) | Recorded version | `schema_migrations.name` |
| --- | --- | --- |
| `20261207100000` | `20261207143111` | `20261207100000_technician_notes` |
| `20261207100100` | `20261207143119` | `20261207100100_recall_fields` |
| `20261207100200` | `20261207143124` | `20261207100200_implant_and_tooth_doctor` |
| `20261207200000` | `20261207143130` | `20261207200000_payment_timestamptz` |
| `20261207310000` | `20261207143136` | `20261207310000_lead_phone_and_delete` |
| `20261207320000` | `20261207143142` | `20261207320000_appointment_schedule_guard` |
| `20261207410000` | `20261207143147` | `20261207410000_stats_is_test` |
| `20261207500000` | `20261207143153` | `20261207500000_doctor_leads_and_list_indexes` |

`20261207330000_clinic_secret_redaction` was not applied. That file has been removed so a push cannot run it. Do not mark `20261207330000` applied.

Run this from the repo root, against the linked project, so `repair --status applied` can read each local file and upsert its `version`, `name`, and `statements`. Insert the filename versions first. Delete the clock versions only after that insert succeeds. Deleting first would leave a window where `db push` runs the eight files again.

```bash
supabase migration repair --linked --status applied \
  20261207100000 \
  20261207100100 \
  20261207100200 \
  20261207200000 \
  20261207310000 \
  20261207320000 \
  20261207410000 \
  20261207500000

supabase migration repair --linked --status reverted \
  20261207143111 \
  20261207143119 \
  20261207143124 \
  20261207143130 \
  20261207143136 \
  20261207143142 \
  20261207143147 \
  20261207143153
```

`--status applied` upserts `supabase_migrations.schema_migrations (version, name, statements)` from the local file. `--status reverted` runs `DELETE FROM supabase_migrations.schema_migrations WHERE version = ANY(...)`.

The same mapping as SQL, in one transaction. It copies `name` and `statements` off the clock row, then deletes that row. It does not copy `idempotency_key` (that column is unique). Do not run this and the CLI repair both.

```sql
BEGIN;

INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
SELECT '20261207100000', name, statements
FROM supabase_migrations.schema_migrations WHERE version = '20261207143111'
ON CONFLICT (version) DO UPDATE SET name = EXCLUDED.name, statements = EXCLUDED.statements;

INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
SELECT '20261207100100', name, statements
FROM supabase_migrations.schema_migrations WHERE version = '20261207143119'
ON CONFLICT (version) DO UPDATE SET name = EXCLUDED.name, statements = EXCLUDED.statements;

INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
SELECT '20261207100200', name, statements
FROM supabase_migrations.schema_migrations WHERE version = '20261207143124'
ON CONFLICT (version) DO UPDATE SET name = EXCLUDED.name, statements = EXCLUDED.statements;

INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
SELECT '20261207200000', name, statements
FROM supabase_migrations.schema_migrations WHERE version = '20261207143130'
ON CONFLICT (version) DO UPDATE SET name = EXCLUDED.name, statements = EXCLUDED.statements;

INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
SELECT '20261207310000', name, statements
FROM supabase_migrations.schema_migrations WHERE version = '20261207143136'
ON CONFLICT (version) DO UPDATE SET name = EXCLUDED.name, statements = EXCLUDED.statements;

INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
SELECT '20261207320000', name, statements
FROM supabase_migrations.schema_migrations WHERE version = '20261207143142'
ON CONFLICT (version) DO UPDATE SET name = EXCLUDED.name, statements = EXCLUDED.statements;

INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
SELECT '20261207410000', name, statements
FROM supabase_migrations.schema_migrations WHERE version = '20261207143147'
ON CONFLICT (version) DO UPDATE SET name = EXCLUDED.name, statements = EXCLUDED.statements;

INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
SELECT '20261207500000', name, statements
FROM supabase_migrations.schema_migrations WHERE version = '20261207143153'
ON CONFLICT (version) DO UPDATE SET name = EXCLUDED.name, statements = EXCLUDED.statements;

DELETE FROM supabase_migrations.schema_migrations
WHERE version IN (
  '20261207143111',
  '20261207143119',
  '20261207143124',
  '20261207143130',
  '20261207143136',
  '20261207143142',
  '20261207143147',
  '20261207143153'
);

COMMIT;
```

After either form, `supabase migration list --linked` should show the eight filename versions on both local and remote. The clock versions should be gone.

History rows before `20261207143111` are not part of this repair. Several of those also use a clock version instead of the filename (`20261118112637` for `p0_1_drop_execute_sql`, and the later `qa_review_*` rows that have no file in this repo). `db push` still stops while a remote version has no local file. Fixing that older history is a separate change. This repair only stops the eight files above from running a second time.
