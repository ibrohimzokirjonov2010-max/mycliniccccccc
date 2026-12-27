-- Local RLS check for 20261226120000_users_select_self_or_admin.sql
-- Self-contained on a plain local Postgres: creates crm_private JWT stubs,
-- public.users, and the users policies inside a transaction, then rolls back.
-- Does not apply anything to a remote database.
--
--   psql "$LOCAL_DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/test-users-rls.sql
--
-- Or, after `supabase start`, use the local DB URL from `supabase status`.
-- On local Supabase the real crm_private helpers are reused when they already exist.

BEGIN;

DO $boot$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
END
$boot$;

CREATE SCHEMA IF NOT EXISTS crm_private;

CREATE OR REPLACE FUNCTION pg_temp.jwt_claim(p_key text)
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claims', true)::json -> 'app_metadata' ->> p_key, '');
$$;

DO $helpers$
BEGIN
  IF to_regprocedure('crm_private.jwt_clinic_id()') IS NULL THEN
    EXECUTE $fn$
      CREATE FUNCTION crm_private.jwt_clinic_id() RETURNS text
      LANGUAGE sql STABLE AS $body$
        SELECT NULLIF(current_setting('request.jwt.claims', true)::json -> 'app_metadata' ->> 'clinic_id', '')
      $body$
    $fn$;
  END IF;
  IF to_regprocedure('crm_private.jwt_user_id()') IS NULL THEN
    EXECUTE $fn$
      CREATE FUNCTION crm_private.jwt_user_id() RETURNS text
      LANGUAGE sql STABLE AS $body$
        SELECT NULLIF(current_setting('request.jwt.claims', true)::json -> 'app_metadata' ->> 'crm_user_id', '')
      $body$
    $fn$;
  END IF;
  IF to_regprocedure('crm_private.is_platform_admin()') IS NULL THEN
    EXECUTE $fn$
      CREATE FUNCTION crm_private.is_platform_admin() RETURNS boolean
      LANGUAGE sql STABLE AS $body$
        SELECT lower(COALESCE(current_setting('request.jwt.claims', true)::json -> 'app_metadata' ->> 'crm_role', '')) = 'superadmin'
      $body$
    $fn$;
  END IF;
END
$helpers$;

CREATE TABLE IF NOT EXISTS public.users (
  id text PRIMARY KEY,
  clinic_id text,
  username text,
  name text,
  full_name text,
  phone text,
  specialty text,
  role text,
  commission_rate numeric,
  base_salary numeric,
  notes text,
  created_at timestamptz DEFAULT now()
);

-- Role helpers read public.users, so they are created after the table exists.
DO $role_helpers$
BEGIN
  IF to_regprocedure('crm_private.current_staff_role()') IS NULL THEN
    EXECUTE $fn$
      CREATE FUNCTION crm_private.current_staff_role() RETURNS text
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = crm_private, public AS $body$
        SELECT lower(btrim(u.role))
        FROM public.users u
        WHERE u.id = crm_private.jwt_user_id()
          AND u.clinic_id = crm_private.jwt_clinic_id()
        LIMIT 1
      $body$
    $fn$;
  END IF;
  IF to_regprocedure('crm_private.is_clinic_admin()') IS NULL THEN
    EXECUTE $fn$
      CREATE FUNCTION crm_private.is_clinic_admin() RETURNS boolean
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = crm_private, public AS $body$
        SELECT crm_private.current_staff_role() IN ('admin', 'owner')
      $body$
    $fn$;
  END IF;
  IF to_regprocedure('crm_private.staff_page_granted(text)') IS NULL THEN
    EXECUTE $fn$
      CREATE FUNCTION crm_private.staff_page_granted(p_key text) RETURNS boolean
      LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = crm_private, public AS $body$
      DECLARE
        notes text;
        blob text;
        flag text;
      BEGIN
        IF crm_private.is_platform_admin() OR crm_private.is_clinic_admin() THEN
          RETURN true;
        END IF;
        SELECT u.notes INTO notes
        FROM public.users u
        WHERE u.id = crm_private.jwt_user_id()
          AND u.clinic_id = crm_private.jwt_clinic_id();
        IF notes IS NULL OR position('[TECH_DATA]' in notes) <> 1 OR position('[END_TECH]' in notes) < 12 THEN
          RETURN false;
        END IF;
        blob := substring(notes from 12 for position('[END_TECH]' in notes) - 12);
        BEGIN
          flag := blob::jsonb -> 'page_access' ->> p_key;
        EXCEPTION WHEN OTHERS THEN
          RETURN false;
        END;
        RETURN flag = 'true';
      END
      $body$
    $fn$;
  END IF;
END
$role_helpers$;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_users_select ON public.users;
CREATE POLICY crm_users_select ON public.users FOR SELECT TO authenticated
  USING (
    crm_private.is_platform_admin()
    OR (
      clinic_id = crm_private.jwt_clinic_id()
      AND (
        crm_private.is_clinic_admin()
        OR id = crm_private.jwt_user_id()
      )
    )
  );

DROP POLICY IF EXISTS crm_users_insert ON public.users;
CREATE POLICY crm_users_insert ON public.users FOR INSERT TO authenticated
  WITH CHECK (
    crm_private.is_platform_admin()
    OR (clinic_id = crm_private.jwt_clinic_id() AND (crm_private.is_clinic_admin() OR crm_private.staff_page_granted('staff')))
  );

DROP POLICY IF EXISTS crm_users_update ON public.users;
CREATE POLICY crm_users_update ON public.users FOR UPDATE TO authenticated
  USING (
    crm_private.is_platform_admin()
    OR (clinic_id = crm_private.jwt_clinic_id() AND (
      crm_private.is_clinic_admin() OR crm_private.staff_page_granted('staff') OR id = crm_private.jwt_user_id()
    ))
  )
  WITH CHECK (crm_private.is_platform_admin() OR clinic_id = crm_private.jwt_clinic_id());

DROP POLICY IF EXISTS crm_users_delete ON public.users;
CREATE POLICY crm_users_delete ON public.users FOR DELETE TO authenticated
  USING (
    crm_private.is_platform_admin()
    OR (clinic_id = crm_private.jwt_clinic_id() AND (crm_private.is_clinic_admin() OR crm_private.staff_page_granted('staff')))
  );

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA crm_private TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.users TO authenticated;
GRANT EXECUTE ON FUNCTION crm_private.jwt_clinic_id() TO authenticated;
GRANT EXECUTE ON FUNCTION crm_private.jwt_user_id() TO authenticated;
GRANT EXECUTE ON FUNCTION crm_private.is_platform_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION crm_private.current_staff_role() TO authenticated;
GRANT EXECUTE ON FUNCTION crm_private.is_clinic_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION crm_private.staff_page_granted(text) TO authenticated;

INSERT INTO public.users (id, clinic_id, username, name, role, notes)
VALUES
  ('rls-owner-a', 'rls-clinic-a', 'rls-owner-a', 'Owner A', 'owner', ''),
  ('rls-admin-a', 'rls-clinic-a', 'rls-admin-a', 'Admin A', 'admin', ''),
  ('rls-doc-a', 'rls-clinic-a', 'rls-doc-a', 'Doctor A', 'doctor', '[TECH_DATA]{"workingHours":{}}[END_TECH]'),
  ('rls-doc-a2', 'rls-clinic-a', 'rls-doc-a2', 'Doctor A2', 'doctor', ''),
  ('rls-staff-a', 'rls-clinic-a', 'rls-staff-a', 'Staff A', 'receptionist', '[TECH_DATA]{"page_access":{"staff":true}}[END_TECH]'),
  ('rls-owner-b', 'rls-clinic-b', 'rls-owner-b', 'Owner B', 'owner', '')
ON CONFLICT (id) DO NOTHING;

CREATE TEMP TABLE users_rls_expect (
  label text PRIMARY KEY,
  expected int NOT NULL
);
GRANT ALL ON users_rls_expect TO authenticated;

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

GRANT EXECUTE ON FUNCTION pg_temp.set_crm_jwt(text, text, text) TO authenticated;

-- Plain doctor sees only own row.
SELECT pg_temp.set_crm_jwt('rls-doc-a', 'rls-clinic-a', 'doctor');
INSERT INTO users_rls_expect VALUES (
  'doctor_select',
  (SELECT count(*) FROM public.users WHERE clinic_id IN ('rls-clinic-a', 'rls-clinic-b'))
);

-- Staff-granted non-admin still sees only own row through PostgREST.
SELECT pg_temp.set_crm_jwt('rls-staff-a', 'rls-clinic-a', 'receptionist');
INSERT INTO users_rls_expect VALUES (
  'staff_granted_select',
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

-- Other clinic owner sees 0 clinic A rows.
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

-- UPDATE of a colleague affects 0 rows for a plain doctor.
WITH updated AS (
  UPDATE public.users SET name = 'Hacked' WHERE id = 'rls-doc-a2' RETURNING id
)
INSERT INTO users_rls_expect VALUES ('doctor_update_colleague_returning', (SELECT count(*) FROM updated));

-- Staff-granted colleague UPDATE also affects 0 rows under the strict SELECT policy.
-- The staff UI writes colleagues through save-staff instead.
SELECT pg_temp.set_crm_jwt('rls-staff-a', 'rls-clinic-a', 'receptionist');
WITH updated AS (
  UPDATE public.users SET name = 'Hacked' WHERE id = 'rls-doc-a2' RETURNING id
)
INSERT INTO users_rls_expect VALUES ('staff_granted_update_colleague', (SELECT count(*) FROM updated));

-- UPDATE ... RETURNING: admin can update a clinic doctor and read the row back.
SELECT pg_temp.set_crm_jwt('rls-admin-a', 'rls-clinic-a', 'admin');
WITH updated AS (
  UPDATE public.users SET name = 'Doctor A2' WHERE id = 'rls-doc-a2' RETURNING id
)
INSERT INTO users_rls_expect VALUES ('admin_update_other_returning', (SELECT count(*) FROM updated));

RESET ROLE;

DO $$
DECLARE
  rec record;
  actual int;
BEGIN
  FOR rec IN SELECT * FROM users_rls_expect LOOP
    actual := rec.expected;
    IF rec.label = 'doctor_select' AND actual <> 1 THEN
      RAISE EXCEPTION 'doctor_select expected 1, got %', actual;
    ELSIF rec.label = 'staff_granted_select' AND actual <> 1 THEN
      RAISE EXCEPTION 'staff_granted_select expected 1, got %', actual;
    ELSIF rec.label = 'admin_select' AND actual <> 5 THEN
      RAISE EXCEPTION 'admin_select expected 5 clinic A rows, got %', actual;
    ELSIF rec.label = 'owner_select' AND actual <> 5 THEN
      RAISE EXCEPTION 'owner_select expected 5 clinic A rows, got %', actual;
    ELSIF rec.label = 'platform_select' AND actual <> 6 THEN
      RAISE EXCEPTION 'platform_select expected 6, got %', actual;
    ELSIF rec.label = 'other_clinic_select' AND actual <> 0 THEN
      RAISE EXCEPTION 'other_clinic_select expected 0 clinic A rows, got %', actual;
    ELSIF rec.label = 'doctor_update_own_returning' AND actual <> 1 THEN
      RAISE EXCEPTION 'doctor_update_own_returning expected 1, got %', actual;
    ELSIF rec.label = 'doctor_update_colleague_returning' AND actual <> 0 THEN
      RAISE EXCEPTION 'doctor_update_colleague_returning expected 0, got %', actual;
    ELSIF rec.label = 'staff_granted_update_colleague' AND actual <> 0 THEN
      RAISE EXCEPTION 'staff_granted_update_colleague expected 0, got %', actual;
    ELSIF rec.label = 'admin_update_other_returning' AND actual <> 1 THEN
      RAISE EXCEPTION 'admin_update_other_returning expected 1, got %', actual;
    END IF;
  END LOOP;
  RAISE NOTICE 'users RLS checks passed';
END;
$$;

ROLLBACK;
