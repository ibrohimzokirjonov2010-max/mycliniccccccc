-- Production test follow-up. Idempotent. Do not DROP tables or columns.
-- Production already applied the fdi_ok grant as hotfix version 20261202185839
-- (qa_review_grant_fdi_ok). This file repeats that grant and adds the privilege
-- guard plus the Tashkent cash-day rule for databases that already ran 20261202190000
-- and 20261202191000.

-- fdi_ok is called from SECURITY INVOKER triggers (reject_bad_appointment,
-- reject_bad_plan). The caller needs EXECUTE. GRANT is safe to repeat.
GRANT EXECUTE ON FUNCTION crm_private.fdi_ok(text) TO authenticated, service_role;

-- Policy helpers are called as the session role. These grants already exist in
-- 20261202191000 and 20261118120400. Repeated here so a missing grant is restored.
-- Trigger functions (reject_bad_*, write_audit, reject_closed_day) stay revoked:
-- PostgreSQL runs them as triggers, and granting them would expose them as RPC.
GRANT EXECUTE ON FUNCTION crm_private.jwt_text(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION crm_private.effective_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION crm_private.can_write() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION crm_private.not_doctor() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION crm_private.can_see_patient(text, text, text) TO authenticated, service_role;

-- users UPDATE allows a person to edit their own row. users_role_guard (created
-- outside this repo) does not freeze staff_role, so a viewer or doctor can set
-- staff_role = 'admin' through PostgREST and effective_role() follows it.
-- This trigger runs first (qa_ sorts before users_). A service_role write, which
-- is how api/auth.js save-staff updates staff, is left unchanged. postgres and
-- supabase_admin cover the SQL editor. The function is INVOKER on purpose: a
-- DEFINER function would see current_user as the owner and would never freeze.
CREATE OR REPLACE FUNCTION crm_private.users_privilege_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = crm_private, public
AS $$
DECLARE
  actor text;
BEGIN
  IF TG_OP IS DISTINCT FROM 'UPDATE' THEN
    RETURN NEW;
  END IF;

  actor := NULLIF(current_setting('request.jwt.claim.role', true), '');
  IF actor IS NULL AND COALESCE(current_setting('request.jwt.claims', true), '') ~ '^\s*\{' THEN
    actor := NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '');
  END IF;

  IF actor = 'service_role'
     OR current_user IN ('service_role', 'postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  NEW.staff_role := OLD.staff_role;
  NEW.role := OLD.role;
  NEW.clinic_id := OLD.clinic_id;
  NEW.login_disabled := OLD.login_disabled;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION crm_private.users_privilege_guard() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF to_regclass('public.users') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'qa_users_privilege_guard') THEN
    CREATE TRIGGER qa_users_privilege_guard
      BEFORE UPDATE ON public.users
      FOR EACH ROW
      EXECUTE FUNCTION crm_private.users_privilege_guard();
  END IF;
END;
$$;

-- Replace the cash-day function on databases that already applied the session-zone version.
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
