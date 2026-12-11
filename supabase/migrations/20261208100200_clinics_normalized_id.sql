-- Clinic ids compare equal when "-" and "_" are the same character (login norm()).
-- Existing ids are not rewritten. A normalized collision blocks this file
-- instead of dropping a clinic.
-- The id cannot change after insert.
-- Do not apply to production until CEO approval after the migration-history repair.
-- Rollback: supabase/rollbacks/20261208100200_clinics_normalized_id_rollback.sql

DO $$
DECLARE
  collisions integer;
BEGIN
  SELECT count(*) INTO collisions FROM (
    SELECT lower(replace(id, '-', '_')) AS norm_id
    FROM public.clinics
    GROUP BY 1
    HAVING count(*) > 1
  ) dupes;
  IF collisions > 0 THEN
    RAISE EXCEPTION 'clinic normalized id collision: % groups', collisions;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS clinics_id_norm_uidx
  ON public.clinics ((lower(replace(id, '-', '_'))));

CREATE OR REPLACE FUNCTION public.reject_clinic_id_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'clinic_id_immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS clinics_reject_id_change ON public.clinics;
CREATE TRIGGER clinics_reject_id_change
  BEFORE UPDATE OF id ON public.clinics
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_clinic_id_change();

REVOKE ALL ON FUNCTION public.reject_clinic_id_change() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
