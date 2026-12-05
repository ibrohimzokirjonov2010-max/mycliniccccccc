-- Rollback for 20261205100100_doctor_own_rows_and_clinic_select.sql
-- Removes the doctor restrictive policies and restores table-level SELECT
-- on public.clinics for authenticated (password included, as before).
-- Does not delete clinic, payment, or debt rows.

DROP POLICY IF EXISTS crm_doctor_own_payments ON public.payments;
DROP POLICY IF EXISTS crm_doctor_own_debts ON public.debts;

DROP FUNCTION IF EXISTS crm_private.doctor_owns_payment(text, text);

GRANT SELECT ON TABLE public.clinics TO authenticated;

DROP POLICY IF EXISTS crm_clinics_select ON public.clinics;
CREATE POLICY crm_clinics_select ON public.clinics
  FOR SELECT
  TO authenticated
  USING (
    (id = crm_private.jwt_clinic_id())
    OR crm_private.is_platform_admin()
  );

NOTIFY pgrst, 'reload schema';
