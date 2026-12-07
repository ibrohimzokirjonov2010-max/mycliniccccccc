-- Doctors only read leads assigned to them. Clinic owner and admin still see every lead.
-- List indexes for the pages that sort payments, appointments, and staff by clinic.
-- No row updates and no deletes. anon is not granted.
-- Rollback: supabase/rollbacks/20261207500000_doctor_leads_and_list_indexes_rollback.sql

CREATE OR REPLACE FUNCTION crm_private.doctor_sees_lead(p_assigned text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = crm_private, public
AS $fn$
DECLARE
  uid text;
  uname text;
BEGIN
  IF COALESCE(crm_private.effective_role(), '') IS DISTINCT FROM 'doctor' THEN
    RETURN true;
  END IF;

  uid := crm_private.jwt_text('crm_user_id');
  IF uid IS NULL THEN
    RETURN false;
  END IF;

  IF NULLIF(btrim(p_assigned), '') IS NULL THEN
    RETURN false;
  END IF;

  IF btrim(p_assigned) = uid THEN
    RETURN true;
  END IF;

  SELECT COALESCE(NULLIF(btrim(u.full_name), ''), NULLIF(btrim(u.name), ''), '')
    INTO uname
  FROM public.users AS u
  WHERE u.id = uid
    AND u.clinic_id = crm_private.jwt_clinic_id()
  LIMIT 1;

  IF uname <> '' AND lower(btrim(p_assigned)) = lower(uname) THEN
    RETURN true;
  END IF;

  RETURN false;
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.doctor_sees_lead(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION crm_private.doctor_sees_lead(text) TO authenticated, service_role;

DO $lead_select$
BEGIN
  IF to_regclass('public.leads') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY';
  EXECUTE 'DROP POLICY IF EXISTS crm_leads_doctor_select ON public.leads';
  EXECUTE $sql$
    CREATE POLICY crm_leads_doctor_select ON public.leads
      AS RESTRICTIVE
      FOR SELECT
      TO authenticated
      USING ((SELECT crm_private.doctor_sees_lead(assigned_to)))
  $sql$;
  EXECUTE 'CREATE INDEX IF NOT EXISTS idx_leads_clinic_assigned ON public.leads (clinic_id, assigned_to)';
END
$lead_select$;

CREATE INDEX IF NOT EXISTS idx_payments_clinic_date ON public.payments (clinic_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_appointments_clinic_date ON public.appointments (clinic_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_users_clinic_username ON public.users (clinic_id, username);

DO $case_indexes$
BEGIN
  IF to_regclass('public.xrays') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_xrays_clinic_type_created ON public.xrays (clinic_id, xray_type, created_date DESC)';
  END IF;
  IF to_regclass('public.cases') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_cases_clinic_created ON public.cases (clinic_id, created_date DESC)';
  END IF;
END
$case_indexes$;

NOTIFY pgrst, 'reload schema';
