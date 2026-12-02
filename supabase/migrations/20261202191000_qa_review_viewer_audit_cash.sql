-- Viewer role, audit log, and daily cash close.
-- Additive only. users.role check is not dropped: viewer is stored in staff_role.
-- Not applied to production by this change.

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS staff_role TEXT;

CREATE SCHEMA IF NOT EXISTS crm_private;

CREATE OR REPLACE FUNCTION crm_private.jwt_text(claim text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm_private, public
AS $$
  SELECT NULLIF(btrim(auth.jwt() -> 'app_metadata' ->> claim), '');
$$;

CREATE OR REPLACE FUNCTION crm_private.effective_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm_private, public
AS $$
  SELECT CASE lower(btrim(COALESCE(NULLIF(u.staff_role, ''), u.role, '')))
    WHEN 'owner' THEN 'admin'
    WHEN 'egasi' THEN 'admin'
    WHEN 'nazoratchi' THEN 'viewer'
    ELSE lower(btrim(COALESCE(NULLIF(u.staff_role, ''), u.role, '')))
  END
  FROM public.users AS u
  WHERE u.id = crm_private.jwt_text('crm_user_id')
    AND u.clinic_id = crm_private.jwt_text('clinic_id')
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION crm_private.can_write()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm_private, public
AS $$
  SELECT COALESCE(crm_private.effective_role(), '') IS DISTINCT FROM 'viewer';
$$;

CREATE OR REPLACE FUNCTION crm_private.not_doctor()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm_private, public
AS $$
  SELECT COALESCE(crm_private.effective_role(), '') IS DISTINCT FROM 'doctor';
$$;

DROP FUNCTION IF EXISTS crm_private.can_see_patient(text, text);

CREATE OR REPLACE FUNCTION crm_private.can_see_patient(p_id text, p_doctor text, p_provider text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = crm_private, public
AS $$
DECLARE
  uid text;
  uname text;
  clinic text;
BEGIN
  IF COALESCE(crm_private.effective_role(), '') IS DISTINCT FROM 'doctor' THEN
    RETURN true;
  END IF;
  uid := crm_private.jwt_text('crm_user_id');
  clinic := crm_private.jwt_text('clinic_id');
  SELECT COALESCE(NULLIF(btrim(u.full_name), ''), NULLIF(btrim(u.name), ''), '')
    INTO uname
  FROM public.users AS u
  WHERE u.id = uid
  LIMIT 1;
  -- Unassigned rows stay visible. Only a patient tied to another doctor is hidden.
  IF NULLIF(btrim(p_doctor), '') IS NULL AND NULLIF(btrim(p_provider), '') IS NULL THEN
    RETURN true;
  END IF;
  IF NULLIF(btrim(p_doctor), '') = uid THEN
    RETURN true;
  END IF;
  IF NULLIF(btrim(p_provider), '') = uid
     OR (uname <> '' AND NULLIF(btrim(p_provider), '') = uname) THEN
    RETURN true;
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.appointments AS visit
    WHERE visit.patient_id = p_id
      AND visit.clinic_id = clinic
      AND (
        visit.doctor_id = uid
        OR (uname <> '' AND NULLIF(btrim(visit.doctor_name), '') = uname)
      )
  ) THEN
    RETURN true;
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.treatment_plans AS plan
    WHERE plan.patient_id = p_id
      AND plan.clinic_id = clinic
      AND (
        plan.doctor_id = uid
        OR (uname <> '' AND NULLIF(btrim(plan.doctor_name), '') = uname)
      )
  ) THEN
    RETURN true;
  END IF;
  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION crm_private.jwt_text(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION crm_private.effective_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION crm_private.can_write() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION crm_private.not_doctor() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION crm_private.can_see_patient(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION crm_private.jwt_text(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION crm_private.effective_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION crm_private.can_write() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION crm_private.not_doctor() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION crm_private.can_see_patient(text, text, text) TO authenticated, service_role;

DO $$
BEGIN
  IF to_regclass('public.patients') IS NOT NULL THEN
    DROP POLICY IF EXISTS qa_patients_doctor_own ON public.patients;
    CREATE POLICY qa_patients_doctor_own ON public.patients
      AS RESTRICTIVE FOR SELECT TO authenticated
      USING ((SELECT crm_private.can_see_patient(id, doctor_id, main_treatment_provider)));
  END IF;
END;
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['patients', 'appointments', 'payments', 'services', 'treatment_plans', 'expenses', 'inventory', 'debts'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      CONTINUE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = 'qa_viewer_no_insert') THEN
      EXECUTE format('CREATE POLICY qa_viewer_no_insert ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((SELECT crm_private.can_write()))', t);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = 'qa_viewer_no_update') THEN
      EXECUTE format('CREATE POLICY qa_viewer_no_update ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING ((SELECT crm_private.can_write())) WITH CHECK ((SELECT crm_private.can_write()))', t);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = 'qa_viewer_no_delete') THEN
      EXECUTE format('CREATE POLICY qa_viewer_no_delete ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING ((SELECT crm_private.can_write()))', t);
    END IF;
  END LOOP;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.inventory') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'inventory' AND policyname = 'qa_inventory_no_doctor') THEN
    CREATE POLICY qa_inventory_no_doctor ON public.inventory
      AS RESTRICTIVE FOR ALL TO authenticated
      USING ((SELECT crm_private.not_doctor()))
      WITH CHECK ((SELECT crm_private.not_doctor()));
  END IF;
  IF to_regclass('public.debts') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'debts' AND policyname = 'qa_debts_no_doctor') THEN
    CREATE POLICY qa_debts_no_doctor ON public.debts
      AS RESTRICTIVE FOR ALL TO authenticated
      USING ((SELECT crm_private.not_doctor()))
      WITH CHECK ((SELECT crm_private.not_doctor()));
  END IF;
  IF to_regclass('public.services') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'services' AND policyname = 'qa_services_doctor_read') THEN
    CREATE POLICY qa_services_doctor_read ON public.services
      AS RESTRICTIVE FOR INSERT TO authenticated
      WITH CHECK ((SELECT crm_private.not_doctor()));
    CREATE POLICY qa_services_doctor_update ON public.services
      AS RESTRICTIVE FOR UPDATE TO authenticated
      USING ((SELECT crm_private.not_doctor()))
      WITH CHECK ((SELECT crm_private.not_doctor()));
    CREATE POLICY qa_services_doctor_delete ON public.services
      AS RESTRICTIVE FOR DELETE TO authenticated
      USING ((SELECT crm_private.not_doctor()));
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.audit_log (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL,
  actor_id TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qa_audit_clinic ON public.audit_log (clinic_id, created_at DESC);

CREATE OR REPLACE FUNCTION crm_private.write_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm_private, public
AS $$
DECLARE
  row_id text;
  clinic text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    row_id := OLD.id;
    clinic := OLD.clinic_id;
  ELSE
    row_id := NEW.id;
    clinic := NEW.clinic_id;
  END IF;
  INSERT INTO public.audit_log (id, clinic_id, actor_id, actor_role, action, entity, record_id)
  VALUES (
    'audit-' || md5(clock_timestamp()::text || random()::text || COALESCE(row_id, '')),
    COALESCE(clinic, ''),
    crm_private.jwt_text('crm_user_id'),
    crm_private.effective_role(),
    lower(TG_OP),
    TG_TABLE_NAME,
    row_id
  );
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION crm_private.write_audit() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['patients', 'appointments', 'payments', 'treatment_plans', 'expenses', 'services'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      CONTINUE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'qa_audit_' || t) THEN
      EXECUTE format(
        'CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION crm_private.write_audit()',
        'qa_audit_' || t, t
      );
    END IF;
  END LOOP;
END;
$$;

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.audit_log TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'audit_log' AND policyname = 'qa_audit_read') THEN
    CREATE POLICY qa_audit_read ON public.audit_log
      FOR SELECT TO authenticated
      USING (
        clinic_id = (SELECT crm_private.jwt_text('clinic_id'))
        AND (SELECT crm_private.effective_role()) IN ('admin', 'viewer')
      );
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.cash_days (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL,
  day DATE NOT NULL,
  cash_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  card_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  closed_at TIMESTAMPTZ,
  closed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_qa_cash_days_clinic_day ON public.cash_days (clinic_id, day);
CREATE INDEX IF NOT EXISTS idx_qa_cash_days_clinic ON public.cash_days (clinic_id, day);

CREATE OR REPLACE FUNCTION crm_private.reject_closed_day()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm_private, public
AS $$
DECLARE
  clinic text;
  target date;
  kind text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    clinic := OLD.clinic_id;
  ELSE
    clinic := NEW.clinic_id;
  END IF;

  SELECT c.data_type INTO kind
  FROM information_schema.columns AS c
  WHERE c.table_schema = 'public'
    AND c.table_name = 'payments'
    AND c.column_name = 'date';

  -- cash_days.day is the Asia/Tashkent calendar date. A date column is already
  -- that calendar day. timestamptz is converted in Tashkent, not the session zone.
  -- A missing date is not treated as today, so an open day stays writable.
  IF kind = 'date' THEN
    IF TG_OP = 'DELETE' THEN
      target := OLD.date;
    ELSE
      target := NEW.date;
    END IF;
  ELSIF kind = 'timestamp without time zone' THEN
    IF TG_OP = 'DELETE' THEN
      target := OLD.date::date;
    ELSE
      target := NEW.date::date;
    END IF;
  ELSE
    IF TG_OP = 'DELETE' THEN
      target := CASE WHEN OLD.date IS NULL THEN NULL ELSE (OLD.date AT TIME ZONE 'Asia/Tashkent')::date END;
    ELSE
      target := CASE WHEN NEW.date IS NULL THEN NULL ELSE (NEW.date AT TIME ZONE 'Asia/Tashkent')::date END;
    END IF;
  END IF;

  IF target IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.cash_days AS closed
    WHERE closed.clinic_id = clinic
      AND closed.day = target
      AND closed.closed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'day_closed';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION crm_private.reject_closed_day() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF to_regclass('public.payments') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'qa_cash_day_guard') THEN
    CREATE TRIGGER qa_cash_day_guard
      BEFORE INSERT OR UPDATE OR DELETE ON public.payments
      FOR EACH ROW EXECUTE FUNCTION crm_private.reject_closed_day();
  END IF;
END;
$$;

ALTER TABLE public.cash_days ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON TABLE public.cash_days TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'cash_days' AND policyname = 'qa_cash_read') THEN
    CREATE POLICY qa_cash_read ON public.cash_days
      FOR SELECT TO authenticated
      USING (
        clinic_id = (SELECT crm_private.jwt_text('clinic_id'))
        AND (SELECT crm_private.effective_role()) IN ('admin', 'viewer', 'receptionist')
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'cash_days' AND policyname = 'qa_cash_close') THEN
    CREATE POLICY qa_cash_close ON public.cash_days
      FOR INSERT TO authenticated
      WITH CHECK (
        clinic_id = (SELECT crm_private.jwt_text('clinic_id'))
        AND (SELECT crm_private.effective_role()) = 'admin'
      );
  END IF;
  DROP POLICY IF EXISTS qa_cash_update ON public.cash_days;
  CREATE POLICY qa_cash_update ON public.cash_days
    FOR UPDATE TO authenticated
    USING (
      clinic_id = (SELECT crm_private.jwt_text('clinic_id'))
      AND (SELECT crm_private.effective_role()) = 'admin'
    )
    WITH CHECK (
      clinic_id = (SELECT crm_private.jwt_text('clinic_id'))
      AND (SELECT crm_private.effective_role()) = 'admin'
    );
END;
$$;

NOTIFY pgrst, 'reload schema';
