-- Schedule guard uses Asia/Tashkent wall time.
--
-- The app writes appointments.date as YYYY-MM-DD. That column is timestamptz,
-- so UTC stores it as 00:00:00+00. The visit clock is appointments.time
-- (text HH:MM). There is no start_time column. Mobile start_time is only
-- the instant a visit is marked in progress and is not the booked slot.
--
-- 00:00 UTC is 05:00 the same calendar day in Tashkent. That 05:00 is the
-- offset, not the visit, so a date-only row keeps appointments.time even
-- when the visit is 00:00–05:00. A real instant at 19:00–23:59 UTC is
-- 00:00–04:59 the next morning in Tashkent and uses that next weekday.
-- The previous function took the UTC rendering of date (::text) for the day.
--
-- Rollback: supabase/rollbacks/20261207620000_appointment_tashkent_wall_rollback.sql

CREATE OR REPLACE FUNCTION crm_private.appointment_wall_clock(p_date timestamptz, p_time text)
RETURNS TABLE (day_key text, slot text)
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog
AS $fn$
DECLARE
  raw_time text := btrim(COALESCE(p_time, ''));
  utc_local timestamp;
  tashkent_local timestamp;
  clock text := NULL;
BEGIN
  IF raw_time ~ '^\d{1,2}:\d{2}(:\d{2})?$' THEN
    BEGIN
      clock := to_char(raw_time::time, 'HH24:MI');
    EXCEPTION WHEN others THEN
      clock := NULL;
    END;
  END IF;

  IF p_date IS NULL THEN
    day_key := NULL;
    slot := clock;
    RETURN NEXT;
    RETURN;
  END IF;

  utc_local := p_date AT TIME ZONE 'UTC';
  tashkent_local := p_date AT TIME ZONE 'Asia/Tashkent';
  day_key := to_char(tashkent_local, 'YYYY-MM-DD');

  IF clock IS NOT NULL THEN
    slot := clock;
  ELSIF utc_local::time <> time '00:00:00' THEN
    slot := to_char(tashkent_local, 'HH24:MI');
  ELSE
    slot := NULL;
  END IF;
  RETURN NEXT;
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.appointment_wall_clock(timestamptz, text) FROM PUBLIC, anon, authenticated;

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
