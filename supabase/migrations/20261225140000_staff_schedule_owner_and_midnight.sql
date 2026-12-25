-- Staff weekly hours live in users.notes [TECH_DATA].workingHours.
-- There is no users."workingHours" column on production.
--
-- 1. An employee of a clinic (a non-owner whose clinic already has an
--    admin/owner) cannot change their own workingHours. The clinic owner
--    or admin still can. A solo doctor with no other owner may still save
--    their own hours. Other self-profile fields stay writable.
-- 2. A closing clock of 00:00 or 24:00 means midnight (1440 minutes).
-- 3. When a doctor has saved hours, those hours are the booking window.
--    Clinic hours still apply when the doctor has no stored schedule.
--
-- Does not change crm_users_update. Employees can still edit their name,
-- phone, and password. Role gating is not widened.
--
-- Rollback: supabase/rollbacks/20261225140000_staff_schedule_owner_and_midnight_rollback.sql

CREATE OR REPLACE FUNCTION crm_private.notes_working_hours(p_notes text)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path = crm_private, public
AS $fn$
DECLARE
  blob text;
  parsed jsonb;
  endpos integer;
BEGIN
  IF p_notes IS NULL OR position('[TECH_DATA]' in p_notes) <> 1 THEN
    RETURN NULL;
  END IF;
  endpos := position('[END_TECH]' in p_notes);
  IF endpos <= 12 THEN
    RETURN NULL;
  END IF;
  blob := substring(p_notes from 12 for endpos - 12);
  BEGIN
    parsed := blob::jsonb;
  EXCEPTION WHEN others THEN
    RETURN NULL;
  END;
  IF parsed ? 'workingHours' AND jsonb_typeof(parsed->'workingHours') = 'object' THEN
    RETURN parsed->'workingHours';
  END IF;
  IF parsed ? 'workingHours' AND jsonb_typeof(parsed->'workingHours') = 'string' THEN
    BEGIN
      parsed := (parsed->>'workingHours')::jsonb;
    EXCEPTION WHEN others THEN
      RETURN NULL;
    END;
    IF parsed IS NOT NULL AND jsonb_typeof(parsed) = 'object' THEN
      RETURN parsed;
    END IF;
  END IF;
  RETURN NULL;
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.notes_working_hours(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION crm_private.clinic_has_other_owner(p_clinic_id text, p_user_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm_private, public
AS $fn$
  SELECT EXISTS (
    SELECT 1
    FROM public.users AS u
    WHERE u.clinic_id = p_clinic_id
      AND u.id IS DISTINCT FROM p_user_id
      AND lower(btrim(COALESCE(u.role, ''))) IN ('admin', 'owner')
  );
$fn$;

REVOKE ALL ON FUNCTION crm_private.clinic_has_other_owner(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION crm_private.clinic_has_other_owner(text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION crm_private.reject_employee_schedule_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, crm_private, public
AS $fn$
DECLARE
  old_hours jsonb;
  new_hours jsonb;
  actor text;
  actor_role text;
BEGIN
  old_hours := crm_private.notes_working_hours(OLD.notes);
  new_hours := crm_private.notes_working_hours(NEW.notes);
  IF old_hours IS NOT DISTINCT FROM new_hours THEN
    RETURN NEW;
  END IF;

  actor := crm_private.jwt_user_id();
  IF actor IS NULL THEN
    RETURN NEW;
  END IF;
  IF crm_private.is_platform_admin()
     OR (
       crm_private.is_clinic_admin()
       AND NEW.clinic_id IS NOT DISTINCT FROM crm_private.jwt_clinic_id()
     ) THEN
    RETURN NEW;
  END IF;

  actor_role := COALESCE(crm_private.current_staff_role(), '');
  IF NEW.id = actor
     AND actor_role = 'doctor'
     AND NOT crm_private.clinic_has_other_owner(NEW.clinic_id, NEW.id) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'working hours are set by the clinic owner' USING ERRCODE = '42501';
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.reject_employee_schedule_change() FROM PUBLIC, anon, authenticated;

DO $trg$
BEGIN
  IF to_regclass('public.users') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'DROP TRIGGER IF EXISTS crm_reject_employee_schedule_change ON public.users';
  EXECUTE 'CREATE TRIGGER crm_reject_employee_schedule_change
    BEFORE UPDATE OF notes ON public.users
    FOR EACH ROW
    EXECUTE FUNCTION crm_private.reject_employee_schedule_change()';
END
$trg$;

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
  end_clock text;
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
  end_clock := btrim(rowj->>'end');
  hh := split_part(end_clock, ':', 1)::integer;
  mm := COALESCE(NULLIF(split_part(end_clock, ':', 2), ''), '0')::integer;
  end_min := hh * 60 + mm;
  IF end_clock IN ('00:00', '24:00') OR end_min = 0 THEN
    end_min := 24 * 60;
  END IF;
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
SET search_path = pg_catalog, crm_private, public
AS $fn$
DECLARE
  problem text;
  hours jsonb;
  role text;
  overridden boolean;
  wall_day text;
  wall_slot text;
  clinic_id text;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.date IS NOT DISTINCT FROM OLD.date
     AND NEW.time IS NOT DISTINCT FROM OLD.time
     AND NEW.doctor_id IS NOT DISTINCT FROM OLD.doctor_id THEN
    RETURN NEW;
  END IF;

  SELECT w.day_key, w.slot
    INTO wall_day, wall_slot
    FROM crm_private.appointment_wall_clock(NEW.date::timestamptz, NEW.time::text) AS w;

  hours := crm_private.user_working_hours(NEW.doctor_id);
  problem := crm_private.appointment_schedule_problem(hours, wall_day, wall_slot);

  -- Clinic hours fill in only when this doctor has no saved schedule.
  IF (problem IS NULL OR problem = '') AND (hours IS NULL OR hours = '{}'::jsonb) THEN
    SELECT u.clinic_id INTO clinic_id FROM public.users AS u WHERE u.id = NEW.doctor_id LIMIT 1;
    problem := crm_private.clinic_schedule_problem(clinic_id, wall_day, wall_slot);
  END IF;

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

NOTIFY pgrst, 'reload schema';
