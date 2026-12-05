-- Branch create rules and least privilege on public tables.
-- Trims name, address, and phone on write. New rows need a name and an address.
-- Phone must be empty or +998 and 9 digits, and only when the phone is inserted
-- or actually changed, so an existing letter phone such as 'abc' can still be
-- edited for other fields. Names are unique per clinic, case-insensitive.
-- Does not update or delete existing rows. No branch count limit.
-- Rollback: supabase/rollbacks/20261205170000_branch_create_rules_rollback.sql
-- Apply after 20261205140000_google_identities.sql.

CREATE OR REPLACE FUNCTION crm_private.validate_clinic_branch()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = crm_private, public
AS $fn$
DECLARE
  raw_phone text;
  compact_phone text;
  phone_changed boolean;
BEGIN
  NEW.name := btrim(coalesce(NEW.name, ''));
  NEW.address := btrim(coalesce(NEW.address, ''));
  raw_phone := btrim(coalesce(NEW.phone, ''));
  compact_phone := regexp_replace(raw_phone, '[^0-9+]', '', 'g');
  phone_changed := TG_OP = 'INSERT'
    OR raw_phone IS DISTINCT FROM btrim(coalesce(OLD.phone, ''));

  IF TG_OP = 'INSERT' THEN
    IF NEW.name = '' THEN
      RAISE EXCEPTION 'branch name is required' USING ERRCODE = '23514';
    END IF;
    IF NEW.address = '' THEN
      RAISE EXCEPTION 'branch address is required' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF phone_changed THEN
    IF raw_phone <> '' AND compact_phone !~ '^[+]998[0-9]{9}$' THEN
      RAISE EXCEPTION 'branch phone must be empty or +998 and 9 digits' USING ERRCODE = '23514';
    END IF;
    NEW.phone := compact_phone;
  ELSE
    NEW.phone := OLD.phone;
  END IF;

  RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.validate_clinic_branch() FROM PUBLIC, anon, authenticated;

DO $branch_rules$
BEGIN
  IF to_regclass('public.clinic_branches') IS NULL THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.clinic_branches
    GROUP BY clinic_id, lower(btrim(name))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'duplicate branch names exist; rename them before applying this migration'
      USING ERRCODE = '23505';
  END IF;

  EXECUTE 'DROP TRIGGER IF EXISTS crm_reject_invalid_branch_phone ON public.clinic_branches';
  EXECUTE 'DROP TRIGGER IF EXISTS crm_validate_clinic_branch ON public.clinic_branches';
  EXECUTE 'CREATE TRIGGER crm_validate_clinic_branch
    BEFORE INSERT OR UPDATE ON public.clinic_branches
    FOR EACH ROW
    EXECUTE FUNCTION crm_private.validate_clinic_branch()';

  EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS clinic_branches_name_ci_uidx
    ON public.clinic_branches (clinic_id, lower(btrim(name)))';
END
$branch_rules$;

-- GRANT ALL left TRUNCATE, REFERENCES, and TRIGGER on public tables.
-- Row access stays on the existing SELECT, INSERT, UPDATE, and DELETE grants.
DO $revoke_table_ddl$
DECLARE
  rel record;
BEGIN
  FOR rel IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format(
      'REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE public.%I FROM anon, authenticated',
      rel.relname
    );
  END LOOP;
END
$revoke_table_ddl$;
