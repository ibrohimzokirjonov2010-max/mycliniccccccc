-- Booking guard uses the doctor schedule AND the clinic window.
--
-- user-giw33ls (TEST Doctor Validation) has no workingHours column and no
-- workingHours block in notes, so the previous trigger returned immediately
-- and Saturday 12.12 19:00 was stored. Clinic hours are not a second table:
-- calendar_start_hour / calendar_end_hour live in clinics.logo [EXT] JSON,
-- with working_hours text as the same window written by settings. When
-- neither is stored the window is Du–Sha 09:00–18:00 (Sunday closed).
-- Existing appointment rows are not rewritten.
--
-- Rollback: supabase/rollbacks/20261207700000_clinic_hours_guard_rollback.sql

CREATE OR REPLACE FUNCTION crm_private.clinic_open_minutes(p_clinic_id text)
RETURNS TABLE (start_min integer, end_min integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, crm_private, public
AS $fn$
DECLARE
  raw text;
  blob text;
  js jsonb;
  start_h integer := 9;
  end_h integer := 18;
  wh text;
  found text[];
BEGIN
  IF p_clinic_id IS NOT NULL AND btrim(p_clinic_id) <> '' AND to_regclass('public.clinics') IS NOT NULL THEN
    SELECT c.logo INTO raw FROM public.clinics AS c WHERE c.id = p_clinic_id LIMIT 1;
  END IF;

  IF raw IS NOT NULL AND position('[EXT]' in raw) = 1 AND position('[/EXT]' in raw) > 6 THEN
    blob := substring(raw from 6 for position('[/EXT]' in raw) - 6);
    BEGIN
      js := blob::jsonb;
    EXCEPTION WHEN others THEN
      js := NULL;
    END;
  END IF;

  IF js IS NOT NULL
     AND COALESCE(js->>'calendar_start_hour', '') ~ '^[0-9]+$'
     AND COALESCE(js->>'calendar_end_hour', '') ~ '^[0-9]+$' THEN
    start_h := (js->>'calendar_start_hour')::integer;
    end_h := (js->>'calendar_end_hour')::integer;
  ELSIF js IS NOT NULL AND COALESCE(js->>'working_hours', '') <> '' THEN
    wh := js->>'working_hours';
    found := regexp_match(wh, '([0-9]{1,2})[:.][0-9]{2}[[:space:]]*[-–—][[:space:]]*([0-9]{1,2})[:.][0-9]{2}');
    IF found IS NOT NULL THEN
      start_h := found[1]::integer;
      end_h := found[2]::integer;
    END IF;
  END IF;

  IF start_h < 0 OR start_h > 23 THEN
    start_h := 9;
  END IF;
  IF end_h = 0 THEN
    end_h := 24;
  END IF;
  IF end_h < 1 OR end_h > 24 OR end_h <= start_h THEN
    start_h := 9;
    end_h := 18;
  END IF;

  start_min := start_h * 60;
  end_min := end_h * 60;
  RETURN NEXT;
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.clinic_open_minutes(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION crm_private.clinic_open_minutes(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION crm_private.clinic_schedule_problem(p_clinic_id text, p_date text, p_time text)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, crm_private, public
AS $fn$
DECLARE
  day_key text;
  dow integer;
  open_start integer;
  open_end integer;
  slot_min integer;
  hh integer;
  mm integer;
BEGIN
  IF p_date IS NULL OR btrim(p_date) = '' THEN
    RETURN '';
  END IF;
  day_key := substring(p_date from 1 for 10);
  IF day_key !~ '^\d{4}-\d{2}-\d{2}$' THEN
    RETURN '';
  END IF;

  dow := EXTRACT(DOW FROM day_key::date)::integer;
  IF dow = 0 THEN
    RETURN 'off';
  END IF;

  SELECT w.start_min, w.end_min INTO open_start, open_end
    FROM crm_private.clinic_open_minutes(p_clinic_id) AS w;
  IF open_start IS NULL OR open_end IS NULL THEN
    open_start := 9 * 60;
    open_end := 18 * 60;
  END IF;

  IF p_time IS NULL OR btrim(p_time) = '' OR p_time !~ '^\d{1,2}:\d{2}' THEN
    RETURN '';
  END IF;

  hh := split_part(p_time, ':', 1)::integer;
  mm := COALESCE(NULLIF(split_part(p_time, ':', 2), ''), '0')::integer;
  slot_min := hh * 60 + mm;
  IF slot_min < open_start OR slot_min >= open_end THEN
    RETURN 'outside';
  END IF;
  RETURN '';
EXCEPTION WHEN others THEN
  RETURN '';
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.clinic_schedule_problem(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION crm_private.clinic_schedule_problem(text, text, text) TO service_role;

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

  IF problem IS NULL OR problem = '' THEN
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
