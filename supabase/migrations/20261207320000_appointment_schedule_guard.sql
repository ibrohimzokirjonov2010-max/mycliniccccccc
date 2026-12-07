-- Reject a new or moved appointment that falls on a doctor's day off
-- or outside that doctor's saved hours. Existing rows are not rewritten.
-- An update that does not change date, time, or doctor is left alone,
-- so a note or status edit on an old out-of-hours visit still saves.
-- Owner and admin may pass only when schedule_override is true or the
-- notes contain [SCHEDULE_OVERRIDE]. Doctors cannot override.
-- Hours are read from users."workingHours" when that column exists,
-- otherwise from the [TECH_DATA] block in users.notes.
-- Rollback: supabase/rollbacks/20261207320000_appointment_schedule_guard_rollback.sql

CREATE OR REPLACE FUNCTION crm_private.jwt_crm_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm_private, public
AS $fn$
  SELECT NULLIF(lower(btrim(COALESCE(
    auth.jwt() -> 'app_metadata' ->> 'crm_role',
    auth.jwt() ->> 'crm_role'
  ))), '');
$fn$;

REVOKE ALL ON FUNCTION crm_private.jwt_crm_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION crm_private.jwt_crm_role() TO authenticated, service_role;

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS schedule_override boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION crm_private.user_working_hours(p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = crm_private, public
AS $fn$
DECLARE
  raw text;
  notes text;
  blob text;
  parsed jsonb;
  endpos integer;
BEGIN
  IF p_user_id IS NULL OR btrim(p_user_id) = '' OR to_regclass('public.users') IS NULL THEN
    RETURN NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'workingHours'
  ) THEN
    EXECUTE 'SELECT "workingHours"::text FROM public.users WHERE id = $1 LIMIT 1'
      INTO raw USING p_user_id;
  END IF;

  IF raw IS NOT NULL AND btrim(raw) NOT IN ('', '{}', 'null') THEN
    BEGIN
      parsed := raw::jsonb;
    EXCEPTION WHEN others THEN
      parsed := NULL;
    END;
    IF parsed IS NOT NULL AND jsonb_typeof(parsed) = 'string' THEN
      BEGIN
        parsed := (parsed #>> '{}')::jsonb;
      EXCEPTION WHEN others THEN
        parsed := NULL;
      END;
    END IF;
    IF parsed IS NOT NULL AND jsonb_typeof(parsed) = 'object' AND parsed <> '{}'::jsonb THEN
      RETURN parsed;
    END IF;
  END IF;

  SELECT u.notes INTO notes FROM public.users AS u WHERE u.id = p_user_id LIMIT 1;
  IF notes IS NULL OR position('[TECH_DATA]' in notes) <> 1 THEN
    RETURN NULL;
  END IF;
  endpos := position('[END_TECH]' in notes);
  IF endpos <= 12 THEN
    RETURN NULL;
  END IF;
  blob := substring(notes from 12 for endpos - 12);
  BEGIN
    parsed := blob::jsonb;
  EXCEPTION WHEN others THEN
    RETURN NULL;
  END;
  IF parsed ? 'workingHours' AND jsonb_typeof(parsed->'workingHours') = 'object' THEN
    IF parsed->'workingHours' = '{}'::jsonb THEN
      RETURN NULL;
    END IF;
    RETURN parsed->'workingHours';
  END IF;
  IF parsed ? 'workingHours' AND jsonb_typeof(parsed->'workingHours') = 'string' THEN
    BEGIN
      parsed := (parsed->>'workingHours')::jsonb;
    EXCEPTION WHEN others THEN
      RETURN NULL;
    END;
    IF parsed IS NOT NULL AND jsonb_typeof(parsed) = 'object' AND parsed <> '{}'::jsonb THEN
      RETURN parsed;
    END IF;
  END IF;
  RETURN NULL;
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.user_working_hours(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION crm_private.user_working_hours(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION crm_private.appointment_schedule_problem(p_hours jsonb, p_date text, p_time text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = crm_private, public
AS $fn$
DECLARE
  day_key text;
  dow integer;
  names text[] := ARRAY['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  rowj jsonb;
  open_known boolean;
  start_min integer;
  end_min integer;
  slot_min integer;
  hh integer;
  mm integer;
BEGIN
  IF p_hours IS NULL OR p_hours = '{}'::jsonb OR p_date IS NULL OR btrim(p_date) = '' THEN
    RETURN '';
  END IF;
  day_key := substring(p_date from 1 for 10);
  IF day_key !~ '^\d{4}-\d{2}-\d{2}$' THEN
    RETURN '';
  END IF;
  dow := EXTRACT(DOW FROM day_key::date)::integer;
  rowj := COALESCE(p_hours->dow::text, p_hours->names[dow + 1]);
  IF rowj IS NULL OR jsonb_typeof(rowj) <> 'object' THEN
    IF dow IN (0, 6) THEN
      RETURN 'off';
    END IF;
    RETURN '';
  END IF;

  IF rowj ? 'active' THEN
    open_known := lower(rowj->>'active') IN ('true', 't', '1');
  ELSIF rowj ? 'isOpen' THEN
    open_known := lower(rowj->>'isOpen') IN ('true', 't', '1');
  ELSIF COALESCE(rowj->>'start', '') <> '' OR COALESCE(rowj->>'end', '') <> '' THEN
    open_known := true;
  ELSE
    open_known := NULL;
  END IF;

  IF open_known IS FALSE OR (open_known IS NULL AND dow IN (0, 6)) THEN
    RETURN 'off';
  END IF;

  IF p_time IS NULL OR btrim(p_time) = '' OR COALESCE(rowj->>'start', '') = '' OR COALESCE(rowj->>'end', '') = '' THEN
    RETURN '';
  END IF;

  hh := split_part(p_time, ':', 1)::integer;
  mm := COALESCE(NULLIF(split_part(p_time, ':', 2), ''), '0')::integer;
  slot_min := hh * 60 + mm;
  hh := split_part(rowj->>'start', ':', 1)::integer;
  mm := COALESCE(NULLIF(split_part(rowj->>'start', ':', 2), ''), '0')::integer;
  start_min := hh * 60 + mm;
  hh := split_part(rowj->>'end', ':', 1)::integer;
  mm := COALESCE(NULLIF(split_part(rowj->>'end', ':', 2), ''), '0')::integer;
  end_min := hh * 60 + mm;
  IF slot_min < start_min OR slot_min >= end_min THEN
    RETURN 'outside';
  END IF;
  RETURN '';
EXCEPTION WHEN others THEN
  RETURN '';
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.appointment_schedule_problem(jsonb, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION crm_private.reject_appointment_outside_schedule()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm_private, public
AS $fn$
DECLARE
  problem text;
  hours jsonb;
  role text;
  overridden boolean;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.date IS NOT DISTINCT FROM OLD.date
     AND NEW.time IS NOT DISTINCT FROM OLD.time
     AND NEW.doctor_id IS NOT DISTINCT FROM OLD.doctor_id THEN
    RETURN NEW;
  END IF;

  hours := crm_private.user_working_hours(NEW.doctor_id);
  problem := crm_private.appointment_schedule_problem(hours, NEW.date::text, NEW.time);
  IF problem IS NULL OR problem = '' THEN
    RETURN NEW;
  END IF;

  role := COALESCE(crm_private.jwt_crm_role(), '');
  overridden := COALESCE(NEW.schedule_override, false)
    OR position('[SCHEDULE_OVERRIDE]' in COALESCE(NEW.notes, '')) > 0;
  IF overridden AND role IN ('admin', 'owner') THEN
    RETURN NEW;
  END IF;

  IF problem = 'off' THEN
    RAISE EXCEPTION 'appointment is on the doctor day off' USING ERRCODE = '23514';
  END IF;
  RAISE EXCEPTION 'appointment is outside working hours' USING ERRCODE = '23514';
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.reject_appointment_outside_schedule() FROM PUBLIC, anon, authenticated;

DO $appt$
BEGIN
  IF to_regclass('public.appointments') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'DROP TRIGGER IF EXISTS crm_reject_appointment_outside_schedule ON public.appointments';
  EXECUTE 'CREATE TRIGGER crm_reject_appointment_outside_schedule
    BEFORE INSERT OR UPDATE OF date, time, doctor_id, schedule_override, notes
    ON public.appointments
    FOR EACH ROW
    EXECUTE FUNCTION crm_private.reject_appointment_outside_schedule()';
END
$appt$;

NOTIFY pgrst, 'reload schema';
