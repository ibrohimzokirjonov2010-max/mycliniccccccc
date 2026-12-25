-- Restore the clinic-hours booking guard and drop the employee schedule lock.
-- appointment_schedule_problem returns to the 20261207320000 body (00:00 end = 0 minutes).

DROP TRIGGER IF EXISTS crm_reject_employee_schedule_change ON public.users;
DROP FUNCTION IF EXISTS crm_private.reject_employee_schedule_change();
DROP FUNCTION IF EXISTS crm_private.clinic_has_other_owner(text, text);
DROP FUNCTION IF EXISTS crm_private.notes_working_hours(text);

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

NOTIFY pgrst, 'reload schema';
