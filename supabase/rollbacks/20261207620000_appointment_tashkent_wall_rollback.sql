-- Restore the schedule trigger that read the UTC text of appointments.date.
-- Does not rewrite appointment rows.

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
DROP FUNCTION IF EXISTS crm_private.appointment_wall_clock(timestamptz, text);

NOTIFY pgrst, 'reload schema';
