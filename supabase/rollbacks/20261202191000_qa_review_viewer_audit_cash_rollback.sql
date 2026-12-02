-- Undoes 20261202191000_qa_review_viewer_audit_cash.sql.
-- Drops the new policies, triggers, tables, and staff_role. Audit rows are deleted with the table.

DROP TRIGGER IF EXISTS qa_cash_day_guard ON public.payments;
DROP TRIGGER IF EXISTS qa_audit_patients ON public.patients;
DROP TRIGGER IF EXISTS qa_audit_appointments ON public.appointments;
DROP TRIGGER IF EXISTS qa_audit_payments ON public.payments;
DROP TRIGGER IF EXISTS qa_audit_treatment_plans ON public.treatment_plans;
DROP TRIGGER IF EXISTS qa_audit_expenses ON public.expenses;
DROP TRIGGER IF EXISTS qa_audit_services ON public.services;

DROP POLICY IF EXISTS qa_patients_doctor_own ON public.patients;
DROP POLICY IF EXISTS qa_viewer_no_insert ON public.patients;
DROP POLICY IF EXISTS qa_viewer_no_update ON public.patients;
DROP POLICY IF EXISTS qa_viewer_no_delete ON public.patients;
DROP POLICY IF EXISTS qa_viewer_no_insert ON public.appointments;
DROP POLICY IF EXISTS qa_viewer_no_update ON public.appointments;
DROP POLICY IF EXISTS qa_viewer_no_delete ON public.appointments;
DROP POLICY IF EXISTS qa_viewer_no_insert ON public.payments;
DROP POLICY IF EXISTS qa_viewer_no_update ON public.payments;
DROP POLICY IF EXISTS qa_viewer_no_delete ON public.payments;
DROP POLICY IF EXISTS qa_viewer_no_insert ON public.services;
DROP POLICY IF EXISTS qa_viewer_no_update ON public.services;
DROP POLICY IF EXISTS qa_viewer_no_delete ON public.services;
DROP POLICY IF EXISTS qa_viewer_no_insert ON public.treatment_plans;
DROP POLICY IF EXISTS qa_viewer_no_update ON public.treatment_plans;
DROP POLICY IF EXISTS qa_viewer_no_delete ON public.treatment_plans;
DROP POLICY IF EXISTS qa_viewer_no_insert ON public.expenses;
DROP POLICY IF EXISTS qa_viewer_no_update ON public.expenses;
DROP POLICY IF EXISTS qa_viewer_no_delete ON public.expenses;
DROP POLICY IF EXISTS qa_viewer_no_insert ON public.inventory;
DROP POLICY IF EXISTS qa_viewer_no_update ON public.inventory;
DROP POLICY IF EXISTS qa_viewer_no_delete ON public.inventory;
DROP POLICY IF EXISTS qa_viewer_no_insert ON public.debts;
DROP POLICY IF EXISTS qa_viewer_no_update ON public.debts;
DROP POLICY IF EXISTS qa_viewer_no_delete ON public.debts;
DROP POLICY IF EXISTS qa_inventory_no_doctor ON public.inventory;
DROP POLICY IF EXISTS qa_debts_no_doctor ON public.debts;
DROP POLICY IF EXISTS qa_services_doctor_read ON public.services;
DROP POLICY IF EXISTS qa_services_doctor_update ON public.services;
DROP POLICY IF EXISTS qa_services_doctor_delete ON public.services;
DROP POLICY IF EXISTS qa_audit_read ON public.audit_log;
DROP POLICY IF EXISTS qa_cash_read ON public.cash_days;
DROP POLICY IF EXISTS qa_cash_close ON public.cash_days;
DROP POLICY IF EXISTS qa_cash_update ON public.cash_days;

DROP TABLE IF EXISTS public.audit_log;
DROP TABLE IF EXISTS public.cash_days;

DROP FUNCTION IF EXISTS crm_private.write_audit();
DROP FUNCTION IF EXISTS crm_private.reject_closed_day();
DROP FUNCTION IF EXISTS crm_private.can_see_patient(text, text);
DROP FUNCTION IF EXISTS crm_private.can_see_patient(text, text, text);
DROP FUNCTION IF EXISTS crm_private.not_doctor();
DROP FUNCTION IF EXISTS crm_private.can_write();
DROP FUNCTION IF EXISTS crm_private.effective_role();
DROP FUNCTION IF EXISTS crm_private.jwt_text(text);

ALTER TABLE public.users DROP COLUMN IF EXISTS staff_role;
