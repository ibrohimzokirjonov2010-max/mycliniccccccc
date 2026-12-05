-- Rollback for 20261205170000_branch_create_rules.sql
-- Restores the letter-only phone trigger. Does not rewrite or delete branch rows.
-- Re-grants TRUNCATE, REFERENCES, and TRIGGER, which widens table access again.

DROP TRIGGER IF EXISTS crm_validate_clinic_branch ON public.clinic_branches;
DROP FUNCTION IF EXISTS crm_private.validate_clinic_branch();
DROP INDEX IF EXISTS public.clinic_branches_name_ci_uidx;

CREATE OR REPLACE FUNCTION crm_private.reject_invalid_branch_phone()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = crm_private, public
AS $fn$
BEGIN
  IF NEW.phone IS NOT NULL AND btrim(NEW.phone) <> '' AND NEW.phone ~ '[A-Za-z]' THEN
    RAISE EXCEPTION 'branch phone must not contain letters' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.reject_invalid_branch_phone() FROM PUBLIC, anon, authenticated;

DO $restore_phone$
BEGIN
  IF to_regclass('public.clinic_branches') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'DROP TRIGGER IF EXISTS crm_reject_invalid_branch_phone ON public.clinic_branches';
  EXECUTE 'CREATE TRIGGER crm_reject_invalid_branch_phone
    BEFORE INSERT OR UPDATE OF phone ON public.clinic_branches
    FOR EACH ROW
    EXECUTE FUNCTION crm_private.reject_invalid_branch_phone()';
END
$restore_phone$;

DO $restore_ddl$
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
      'GRANT TRUNCATE, REFERENCES, TRIGGER ON TABLE public.%I TO anon, authenticated',
      rel.relname
    );
  END LOOP;
END
$restore_ddl$;
