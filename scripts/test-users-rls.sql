-- Local RLS check for 20261226120000_users_select_self_or_admin.sql
-- Run against a local Postgres/Supabase that already has crm_private helpers
-- and public.users. This script does not apply the migration by itself.
--
--   psql "$LOCAL_DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/test-users-rls.sql
--
-- It seeds two clinics inside a transaction and rolls back.

BEGIN;

CREATE TEMP TABLE users_rls_expect (
  label text PRIMARY KEY,
  expected int NOT NULL
);

-- JWT helper used by the CRM policies reads request.jwt.claims.
CREATE OR REPLACE FUNCTION pg_temp.set_crm_jwt(p_user_id text, p_clinic_id text, p_role text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object(
    'role', 'authenticated',
    'app_metadata', json_build_object(
      'crm_user_id', p_user_id,
      'clinic_id', p_clinic_id,
      'crm_role', p_role
    )
  )::text, true);
  PERFORM set_config('role', 'authenticated', true);
END;
$$;

INSERT INTO public.users (id, clinic_id, username, name, role, notes)
VALUES
  ('rls-owner-a', 'rls-clinic-a', 'rls-owner-a', 'Owner A', 'owner', ''),
  ('rls-admin-a', 'rls-clinic-a', 'rls-admin-a', 'Admin A', 'admin', ''),
  ('rls-doc-a', 'rls-clinic-a', 'rls-doc-a', 'Doctor A', 'doctor', '[TECH_DATA]{"workingHours":{}}[END_TECH]'),
  ('rls-doc-a2', 'rls-clinic-a', 'rls-doc-a2', 'Doctor A2', 'doctor', ''),
  ('rls-owner-b', 'rls-clinic-b', 'rls-owner-b', 'Owner B', 'owner', '')
ON CONFLICT (id) DO NOTHING;

-- Doctor sees only own row.
SELECT pg_temp.set_crm_jwt('rls-doc-a', 'rls-clinic-a', 'doctor');
INSERT INTO users_rls_expect VALUES (
  'doctor_select',
  (SELECT count(*) FROM public.users WHERE clinic_id IN ('rls-clinic-a', 'rls-clinic-b'))
);

-- Admin sees clinic A only.
SELECT pg_temp.set_crm_jwt('rls-admin-a', 'rls-clinic-a', 'admin');
INSERT INTO users_rls_expect VALUES (
  'admin_select',
  (SELECT count(*) FROM public.users WHERE clinic_id IN ('rls-clinic-a', 'rls-clinic-b'))
);

-- Owner sees clinic A only.
SELECT pg_temp.set_crm_jwt('rls-owner-a', 'rls-clinic-a', 'owner');
INSERT INTO users_rls_expect VALUES (
  'owner_select',
  (SELECT count(*) FROM public.users WHERE clinic_id IN ('rls-clinic-a', 'rls-clinic-b'))
);

-- Platform admin sees both clinics.
SELECT pg_temp.set_crm_jwt('rls-super', 'rls-clinic-a', 'superadmin');
INSERT INTO users_rls_expect VALUES (
  'platform_select',
  (SELECT count(*) FROM public.users WHERE id LIKE 'rls-%')
);

-- Other clinic owner sees clinic B only.
SELECT pg_temp.set_crm_jwt('rls-owner-b', 'rls-clinic-b', 'owner');
INSERT INTO users_rls_expect VALUES (
  'other_clinic_select',
  (SELECT count(*) FROM public.users WHERE clinic_id = 'rls-clinic-a')
);

-- UPDATE ... RETURNING: doctor can update and read back own row.
SELECT pg_temp.set_crm_jwt('rls-doc-a', 'rls-clinic-a', 'doctor');
WITH updated AS (
  UPDATE public.users SET name = 'Doctor A' WHERE id = 'rls-doc-a' RETURNING id
)
INSERT INTO users_rls_expect VALUES ('doctor_update_own_returning', (SELECT count(*) FROM updated));

-- UPDATE ... RETURNING: doctor cannot update a colleague.
WITH updated AS (
  UPDATE public.users SET name = 'Hacked' WHERE id = 'rls-doc-a2' RETURNING id
)
INSERT INTO users_rls_expect VALUES ('doctor_update_colleague_returning', (SELECT count(*) FROM updated));

-- UPDATE ... RETURNING: admin can update a clinic doctor and read the row back.
SELECT pg_temp.set_crm_jwt('rls-admin-a', 'rls-clinic-a', 'admin');
WITH updated AS (
  UPDATE public.users SET name = 'Doctor A2' WHERE id = 'rls-doc-a2' RETURNING id
)
INSERT INTO users_rls_expect VALUES ('admin_update_other_returning', (SELECT count(*) FROM updated));

DO $$
DECLARE
  rec record;
  actual int;
BEGIN
  FOR rec IN SELECT * FROM users_rls_expect LOOP
    actual := rec.expected;
    IF rec.label = 'doctor_select' AND actual <> 1 THEN
      RAISE EXCEPTION 'doctor_select expected 1, got %', actual;
    ELSIF rec.label = 'admin_select' AND actual <> 4 THEN
      RAISE EXCEPTION 'admin_select expected 4 clinic A rows, got %', actual;
    ELSIF rec.label = 'owner_select' AND actual <> 4 THEN
      RAISE EXCEPTION 'owner_select expected 4 clinic A rows, got %', actual;
    ELSIF rec.label = 'platform_select' AND actual <> 5 THEN
      RAISE EXCEPTION 'platform_select expected 5, got %', actual;
    ELSIF rec.label = 'other_clinic_select' AND actual <> 0 THEN
      RAISE EXCEPTION 'other_clinic_select expected 0 clinic A rows, got %', actual;
    ELSIF rec.label = 'doctor_update_own_returning' AND actual <> 1 THEN
      RAISE EXCEPTION 'doctor_update_own_returning expected 1, got %', actual;
    ELSIF rec.label = 'doctor_update_colleague_returning' AND actual <> 0 THEN
      RAISE EXCEPTION 'doctor_update_colleague_returning expected 0, got %', actual;
    ELSIF rec.label = 'admin_update_other_returning' AND actual <> 1 THEN
      RAISE EXCEPTION 'admin_update_other_returning expected 1, got %', actual;
    END IF;
  END LOOP;
  RAISE NOTICE 'users RLS checks passed';
END;
$$;

ROLLBACK;
