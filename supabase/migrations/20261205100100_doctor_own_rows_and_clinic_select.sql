-- Doctor rows and clinic read.
--
-- Payments and debts were visible to every staff member of the clinic
-- because crm_tenant_access is PERMISSIVE and is OR-ed with the other
-- policies. qa_debts_no_doctor never denied doctors for that reason.
-- A RESTRICTIVE policy is AND-ed, so a doctor only keeps a payment row
-- whose doctor_id or doctor_name is theirs. Admins, owners, and other
-- roles still pass (the helper returns true). Unassigned patients stay
-- on the existing can_see_patient rule; this migration does not hide them.
--
-- clinics: authenticated may SELECT every column except password, and
-- only the row whose id is crm_private.jwt_clinic_id (or a platform admin).
-- anon and PUBLIC get no SELECT. service_role is unchanged. No row writes.
--
-- Rollback: supabase/rollbacks/20261205100100_doctor_own_rows_and_clinic_select_rollback.sql

CREATE OR REPLACE FUNCTION crm_private.doctor_owns_payment(p_doctor_id text, p_doctor_name text)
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

  IF NULLIF(btrim(p_doctor_id), '') = uid THEN
    RETURN true;
  END IF;

  SELECT COALESCE(NULLIF(btrim(u.full_name), ''), NULLIF(btrim(u.name), ''), '')
    INTO uname
  FROM public.users AS u
  WHERE u.id = uid
    AND u.clinic_id = crm_private.jwt_clinic_id()
  LIMIT 1;

  IF uname <> '' AND NULLIF(btrim(p_doctor_name), '') = uname THEN
    RETURN true;
  END IF;

  RETURN false;
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.doctor_owns_payment(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION crm_private.doctor_owns_payment(text, text) TO authenticated, service_role;

DO $policies$
BEGIN
  IF to_regclass('public.payments') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS crm_doctor_own_payments ON public.payments';
    EXECUTE $sql$
      CREATE POLICY crm_doctor_own_payments ON public.payments
        AS RESTRICTIVE
        FOR ALL
        TO authenticated
        USING ((SELECT crm_private.doctor_owns_payment(doctor_id, doctor_name)))
        WITH CHECK ((SELECT crm_private.doctor_owns_payment(doctor_id, doctor_name)))
    $sql$;
  END IF;

  IF to_regclass('public.debts') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS crm_doctor_own_debts ON public.debts';
    EXECUTE $sql$
      CREATE POLICY crm_doctor_own_debts ON public.debts
        AS RESTRICTIVE
        FOR ALL
        TO authenticated
        USING (
          (SELECT crm_private.effective_role()) IS DISTINCT FROM 'doctor'
          OR EXISTS (
            SELECT 1
            FROM public.payments AS pay
            WHERE pay.clinic_id = debts.clinic_id
              AND pay.patient_id = debts.patient_id
              AND crm_private.doctor_owns_payment(pay.doctor_id, pay.doctor_name)
          )
        )
        WITH CHECK (
          (SELECT crm_private.effective_role()) IS DISTINCT FROM 'doctor'
          OR EXISTS (
            SELECT 1
            FROM public.payments AS pay
            WHERE pay.clinic_id = debts.clinic_id
              AND pay.patient_id = debts.patient_id
              AND crm_private.doctor_owns_payment(pay.doctor_id, pay.doctor_name)
          )
        )
    $sql$;
  END IF;
END
$policies$;

-- Own clinic row, select only for the password column's exclusion.
-- Insert/update/delete grants are left as they are. RLS still limits rows.
DO $clinic_select$
DECLARE
  cols text;
BEGIN
  IF to_regclass('public.clinics') IS NULL THEN
    RETURN;
  END IF;

  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position)
    INTO cols
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'clinics'
    AND column_name <> 'password';

  IF cols IS NULL THEN
    RETURN;
  END IF;

  EXECUTE 'REVOKE SELECT ON TABLE public.clinics FROM PUBLIC, anon, authenticated';
  EXECUTE format('GRANT SELECT (%s) ON TABLE public.clinics TO authenticated', cols);
END
$clinic_select$;

ALTER TABLE public.clinics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_clinics_select ON public.clinics;
CREATE POLICY crm_clinics_select ON public.clinics
  FOR SELECT
  TO authenticated
  USING (
    id = (SELECT crm_private.jwt_clinic_id())
    OR (SELECT crm_private.is_platform_admin())
  );

NOTIFY pgrst, 'reload schema';
