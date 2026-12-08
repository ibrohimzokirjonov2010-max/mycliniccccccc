-- Owner city, and case-insensitive username uniqueness inside one clinic.
-- Existing rows are not rewritten. The index is not created when a clinic
-- already has two usernames that differ only by case — that needs a manual
-- decision before this file is applied.
-- Do not apply to production until CEO approval after the migration-history repair.
-- Rollback: supabase/rollbacks/20261208100100_users_city_username_unique_rollback.sql

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS city text;

GRANT SELECT (city), INSERT (city), UPDATE (city)
  ON TABLE public.users TO authenticated;

DO $$
DECLARE
  collisions integer;
BEGIN
  SELECT count(*) INTO collisions FROM (
    SELECT clinic_id, lower(username)
    FROM public.users
    WHERE coalesce(btrim(username), '') <> ''
    GROUP BY clinic_id, lower(username)
    HAVING count(*) > 1
  ) dupes;
  IF collisions > 0 THEN
    RAISE EXCEPTION 'users username case collision: % clinic/username groups', collisions;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS users_clinic_username_lower_uidx
  ON public.users (clinic_id, lower(username))
  WHERE coalesce(btrim(username), '') <> '';

NOTIFY pgrst, 'reload schema';
