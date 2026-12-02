-- QA review: columns the app writes, appointment grants, and row checks.
-- Additive only. Nothing is dropped, deleted, or retyped.
-- Not applied to production by this change. Apply by hand after a backup.

ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS card_number TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS comment TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS contact TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS discount_percent NUMERIC(5,2) DEFAULT 0;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS important_info TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS main_treatment_provider TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS payer TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS phone_secondary TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS registration_date DATE;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS doctor_id TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS source TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS total_paid NUMERIC(14,2) DEFAULT 0;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS total_debt NUMERIC(14,2) DEFAULT 0;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS first_name TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS last_name TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS photo_url TEXT;

ALTER TABLE public.treatment_plans ADD COLUMN IF NOT EXISTS discount_percent NUMERIC(5,2) DEFAULT 0;
ALTER TABLE public.treatment_plans ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(14,2) DEFAULT 0;
ALTER TABLE public.treatment_plans ADD COLUMN IF NOT EXISTS doctor_id TEXT;
ALTER TABLE public.treatment_plans ADD COLUMN IF NOT EXISTS doctor_name TEXT;
ALTER TABLE public.treatment_plans ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.treatment_plans ADD COLUMN IF NOT EXISTS patient_name TEXT;
ALTER TABLE public.treatment_plans ADD COLUMN IF NOT EXISTS priority TEXT;
ALTER TABLE public.treatment_plans ADD COLUMN IF NOT EXISTS tooth_number TEXT;
ALTER TABLE public.treatment_plans ADD COLUMN IF NOT EXISTS services JSONB;
ALTER TABLE public.treatment_plans ADD COLUMN IF NOT EXISTS total_price NUMERIC(14,2) DEFAULT 0;
ALTER TABLE public.treatment_plans ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(14,2) DEFAULT 0;
ALTER TABLE public.treatment_plans ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE public.treatment_plans ADD COLUMN IF NOT EXISTS start_date DATE;

ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS tooth_number TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS patient_name TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS patient_phone TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS doctor_name TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS service_name TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS price NUMERIC(14,2) DEFAULT 0;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS duration INTEGER DEFAULT 30;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS duration_minutes INTEGER DEFAULT 30;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS plan_id TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS receipt_url TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS patient_name TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS doctor_id TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS doctor_name TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS method TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS type TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS debt_amount NUMERIC(14,2) DEFAULT 0;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(5,2) DEFAULT 0;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS paid_services TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS service_name TEXT;

ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS custom_category TEXT;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS payment_method TEXT;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS notes TEXT;

CREATE INDEX IF NOT EXISTS idx_qa_patients_clinic_doctor ON public.patients (clinic_id, doctor_id);
CREATE INDEX IF NOT EXISTS idx_qa_appointments_clinic_date ON public.appointments (clinic_id, date);
CREATE INDEX IF NOT EXISTS idx_qa_payments_clinic_patient ON public.payments (clinic_id, patient_id);
CREATE INDEX IF NOT EXISTS idx_qa_payments_clinic_date ON public.payments (clinic_id, date);
CREATE INDEX IF NOT EXISTS idx_qa_plans_patient ON public.treatment_plans (patient_id);

CREATE SCHEMA IF NOT EXISTS crm_private;

CREATE OR REPLACE FUNCTION crm_private.fdi_ok(raw text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = crm_private, public
AS $$
DECLARE
  token text;
  n int;
  quad int;
  pos int;
BEGIN
  IF raw IS NULL OR btrim(raw) = '' THEN
    RETURN true;
  END IF;
  FOREACH token IN ARRAY regexp_split_to_array(raw, '[^0-9]+') LOOP
    IF token IS NULL OR token = '' THEN
      CONTINUE;
    END IF;
    n := token::int;
    quad := n / 10;
    pos := n % 10;
    IF quad BETWEEN 1 AND 4 AND pos BETWEEN 1 AND 8 THEN
      CONTINUE;
    END IF;
    IF quad BETWEEN 5 AND 8 AND pos BETWEEN 1 AND 5 THEN
      CONTINUE;
    END IF;
    RETURN false;
  END LOOP;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION crm_private.reject_bad_patient()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = crm_private, public
AS $$
DECLARE
  incoming text;
  check_birth boolean := false;
  check_phone boolean := false;
BEGIN
  IF TG_OP = 'INSERT' THEN
    check_birth := true;
    check_phone := true;
  ELSE
    check_birth := NEW.birth_date IS DISTINCT FROM OLD.birth_date;
    check_phone := NEW.phone IS DISTINCT FROM OLD.phone;
  END IF;
  IF check_birth AND NEW.birth_date IS NOT NULL AND NEW.birth_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'birth_in_future';
  END IF;
  -- Shared family numbers stay valid. The app only warns.
  IF check_phone THEN
    incoming := right(regexp_replace(COALESCE(NEW.phone, ''), '\D', '', 'g'), 9);
    IF length(incoming) = 9 AND EXISTS (
      SELECT 1
      FROM public.patients AS existing
      WHERE existing.clinic_id = NEW.clinic_id
        AND existing.id IS DISTINCT FROM NEW.id
        AND right(regexp_replace(COALESCE(existing.phone, ''), '\D', '', 'g'), 9) = incoming
    ) THEN
      RAISE NOTICE 'duplicate_phone';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION crm_private.reject_bad_service()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = crm_private, public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.price IS NOT DISTINCT FROM OLD.price THEN
    RETURN NEW;
  END IF;
  IF COALESCE(NEW.price, 0) <= 0 THEN
    RAISE EXCEPTION 'price_zero';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION crm_private.reject_bad_appointment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = crm_private, public
AS $$
DECLARE
  hour_text text;
  hour_num int;
BEGIN
  IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND NEW.tooth_number IS DISTINCT FROM OLD.tooth_number) THEN
    IF NOT crm_private.fdi_ok(NEW.tooth_number) THEN
      RAISE EXCEPTION 'bad_tooth';
    END IF;
  END IF;
  IF TG_OP = 'INSERT' THEN
    hour_text := split_part(COALESCE(NEW.time, ''), ':', 1);
  ELSIF NEW.time IS DISTINCT FROM OLD.time THEN
    hour_text := split_part(COALESCE(NEW.time, ''), ':', 1);
  END IF;
  IF hour_text IS NOT NULL AND hour_text ~ '^[0-9]+$' THEN
    hour_num := hour_text::int;
    IF hour_num >= 23 OR hour_num = 0 THEN
      RAISE EXCEPTION 'outside_hours';
    END IF;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.duration IS NULL OR NEW.duration <= 0 THEN
      NEW.duration := 30;
    END IF;
    IF NEW.duration_minutes IS NULL OR NEW.duration_minutes <= 0 THEN
      NEW.duration_minutes := NEW.duration;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION crm_private.reject_bad_plan()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = crm_private, public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT crm_private.fdi_ok(NEW.tooth_number) THEN
      RAISE EXCEPTION 'bad_tooth';
    END IF;
  ELSIF NEW.tooth_number IS DISTINCT FROM OLD.tooth_number THEN
    IF NOT crm_private.fdi_ok(NEW.tooth_number) THEN
      RAISE EXCEPTION 'bad_tooth';
    END IF;
  END IF;
  IF TG_OP = 'INSERT'
     OR (
       TG_OP = 'UPDATE'
       AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.services IS DISTINCT FROM OLD.services)
     ) THEN
    IF lower(COALESCE(NEW.status, '')) IN ('completed', 'yakunlangan')
       AND (NEW.services IS NULL OR btrim(NEW.services::text) IN ('', '[]', 'null')) THEN
      RAISE EXCEPTION 'empty_plan';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION crm_private.fdi_ok(text) FROM PUBLIC, anon;
-- Invoker triggers call fdi_ok as the session role. Without this grant, appointment
-- and plan writes fail with 42501. GRANT is idempotent.
GRANT EXECUTE ON FUNCTION crm_private.fdi_ok(text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION crm_private.reject_bad_patient() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION crm_private.reject_bad_service() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION crm_private.reject_bad_appointment() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION crm_private.reject_bad_plan() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF to_regclass('public.patients') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'qa_guard_patients') THEN
    CREATE TRIGGER qa_guard_patients
      BEFORE INSERT OR UPDATE ON public.patients
      FOR EACH ROW EXECUTE FUNCTION crm_private.reject_bad_patient();
  END IF;
  IF to_regclass('public.services') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'qa_guard_services') THEN
    CREATE TRIGGER qa_guard_services
      BEFORE INSERT OR UPDATE ON public.services
      FOR EACH ROW EXECUTE FUNCTION crm_private.reject_bad_service();
  END IF;
  IF to_regclass('public.appointments') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'qa_guard_appointments') THEN
    CREATE TRIGGER qa_guard_appointments
      BEFORE INSERT OR UPDATE ON public.appointments
      FOR EACH ROW EXECUTE FUNCTION crm_private.reject_bad_appointment();
  END IF;
  IF to_regclass('public.treatment_plans') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'qa_guard_plans') THEN
    CREATE TRIGGER qa_guard_plans
      BEFORE INSERT OR UPDATE ON public.treatment_plans
      FOR EACH ROW EXECUTE FUNCTION crm_private.reject_bad_plan();
  END IF;
END;
$$;

-- 42501 on appointments: authenticated had no table privilege after anon was revoked.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.appointments TO authenticated;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'appointments' AND policyname = 'qa_appointments_clinic'
  ) THEN
    CREATE POLICY qa_appointments_clinic ON public.appointments
      FOR ALL TO authenticated
      USING (clinic_id = (SELECT NULLIF(btrim(auth.jwt() -> 'app_metadata' ->> 'clinic_id'), '')))
      WITH CHECK (clinic_id = (SELECT NULLIF(btrim(auth.jwt() -> 'app_metadata' ->> 'clinic_id'), '')));
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
