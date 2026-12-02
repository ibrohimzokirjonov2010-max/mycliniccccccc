-- Undoes 20261202190000_qa_review_columns_and_rules.sql.
-- Drops only objects that migration added. Columns are dropped; row data in those columns is lost.
-- Do not run this on production unless the forward migration was applied and you intend to remove it.

DROP TRIGGER IF EXISTS qa_guard_patients ON public.patients;
DROP TRIGGER IF EXISTS qa_guard_services ON public.services;
DROP TRIGGER IF EXISTS qa_guard_appointments ON public.appointments;
DROP TRIGGER IF EXISTS qa_guard_plans ON public.treatment_plans;
DROP POLICY IF EXISTS qa_appointments_clinic ON public.appointments;

DROP FUNCTION IF EXISTS crm_private.reject_bad_patient();
DROP FUNCTION IF EXISTS crm_private.reject_bad_service();
DROP FUNCTION IF EXISTS crm_private.reject_bad_appointment();
DROP FUNCTION IF EXISTS crm_private.reject_bad_plan();
DROP FUNCTION IF EXISTS crm_private.fdi_ok(text);

ALTER TABLE public.patients DROP COLUMN IF EXISTS card_number;
ALTER TABLE public.patients DROP COLUMN IF EXISTS comment;
ALTER TABLE public.patients DROP COLUMN IF EXISTS contact;
ALTER TABLE public.patients DROP COLUMN IF EXISTS discount_percent;
ALTER TABLE public.patients DROP COLUMN IF EXISTS important_info;
ALTER TABLE public.patients DROP COLUMN IF EXISTS main_treatment_provider;
ALTER TABLE public.patients DROP COLUMN IF EXISTS payer;
ALTER TABLE public.patients DROP COLUMN IF EXISTS phone_secondary;
ALTER TABLE public.patients DROP COLUMN IF EXISTS registration_date;
ALTER TABLE public.patients DROP COLUMN IF EXISTS doctor_id;

ALTER TABLE public.treatment_plans DROP COLUMN IF EXISTS discount_percent;
ALTER TABLE public.treatment_plans DROP COLUMN IF EXISTS doctor_id;
ALTER TABLE public.treatment_plans DROP COLUMN IF EXISTS doctor_name;
ALTER TABLE public.treatment_plans DROP COLUMN IF EXISTS tooth_number;

ALTER TABLE public.appointments DROP COLUMN IF EXISTS tooth_number;
ALTER TABLE public.appointments DROP COLUMN IF EXISTS duration;

ALTER TABLE public.payments DROP COLUMN IF EXISTS created_at;
ALTER TABLE public.payments DROP COLUMN IF EXISTS receipt_url;

ALTER TABLE public.expenses DROP COLUMN IF EXISTS custom_category;

DROP INDEX IF EXISTS public.idx_qa_patients_clinic_doctor;
DROP INDEX IF EXISTS public.idx_qa_appointments_clinic_date;
DROP INDEX IF EXISTS public.idx_qa_payments_clinic_patient;
DROP INDEX IF EXISTS public.idx_qa_payments_clinic_date;
DROP INDEX IF EXISTS public.idx_qa_plans_patient;
