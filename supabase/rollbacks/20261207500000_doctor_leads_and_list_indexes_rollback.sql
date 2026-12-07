-- Drop the doctor lead filter and the list indexes added in 20261207500000.
-- Does not rewrite or delete rows.

DROP POLICY IF EXISTS crm_leads_doctor_select ON public.leads;
DROP FUNCTION IF EXISTS crm_private.doctor_sees_lead(text);

DROP INDEX IF EXISTS public.idx_leads_clinic_assigned;
DROP INDEX IF EXISTS public.idx_payments_clinic_date;
DROP INDEX IF EXISTS public.idx_appointments_clinic_date;
DROP INDEX IF EXISTS public.idx_users_clinic_username;
DROP INDEX IF EXISTS public.idx_xrays_clinic_type_created;
DROP INDEX IF EXISTS public.idx_cases_clinic_created;

NOTIFY pgrst, 'reload schema';
