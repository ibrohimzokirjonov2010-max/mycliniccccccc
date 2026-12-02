-- Read grants and the cash-day rule for databases that already applied the earlier
-- qa_review files (including versions 20261202185458 / 20261202185505). Idempotent.
-- Does not drop tables or columns. Do not apply this from the agent.

GRANT USAGE ON SCHEMA crm_private TO authenticated, service_role;

-- Policy helpers. A missing EXECUTE turns a SELECT into 42501.
-- Each grant is skipped when that function is not on this database yet.
DO $$
DECLARE
  sig text;
BEGIN
  FOREACH sig IN ARRAY ARRAY[
    'crm_private.jwt_clinic_id()',
    'crm_private.jwt_user_id()',
    'crm_private.is_platform_admin()',
    'crm_private.is_clinic_admin()',
    'crm_private.current_staff_role()',
    'crm_private.current_plan()',
    'crm_private.staff_page_granted(text)',
    'crm_private.can_access(text, text, text)'
  ]
  LOOP
    IF to_regprocedure(sig) IS NOT NULL THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', sig);
    END IF;
  END LOOP;
END;
$$;

-- authenticated (every signed-in role) can read its own clinic. RLS still limits the row.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.clinics TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.appointments TO authenticated;

DO $$
BEGIN
  IF to_regclass('public.appointments') IS NULL THEN
    RETURN;
  END IF;
  DROP POLICY IF EXISTS qa_appointments_clinic ON public.appointments;
  CREATE POLICY qa_appointments_clinic ON public.appointments
    FOR ALL TO authenticated
    USING (clinic_id = (SELECT crm_private.jwt_clinic_id()))
    WITH CHECK (clinic_id = (SELECT crm_private.jwt_clinic_id()));
END;
$$;

-- payments.date is timestamptz in the shipped schema (FIX_ALL, YANGI). A real date
-- column is used as itself. Text YYYY-MM-DD is used as itself. timestamptz is the
-- Asia/Tashkent calendar day, not the session zone.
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
  raw text;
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

  IF kind = 'date' THEN
    IF TG_OP = 'DELETE' THEN
      target := OLD.date;
    ELSE
      target := NEW.date;
    END IF;
  ELSIF kind IN ('text', 'character varying') THEN
    raw := CASE WHEN TG_OP = 'DELETE' THEN OLD.date::text ELSE NEW.date::text END;
    IF raw ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN
      target := left(raw, 10)::date;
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
