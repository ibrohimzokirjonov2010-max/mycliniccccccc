-- Reject new invalid staff commission and letter-only phones.
-- Existing rows are not rewritten. A later edit of a bad phone or a
-- commission outside 0..100 is rejected. Branch phones with letters
-- are rejected the same way. No rows are deleted.
-- Rollback: supabase/rollbacks/20261205110000_staff_field_checks_rollback.sql

CREATE OR REPLACE FUNCTION crm_private.reject_invalid_staff_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = crm_private, public
AS $fn$
BEGIN
  IF NEW.commission_rate IS NOT NULL AND (NEW.commission_rate < 0 OR NEW.commission_rate > 100) THEN
    RAISE EXCEPTION 'commission_rate must be between 0 and 100' USING ERRCODE = '23514';
  END IF;
  IF NEW.phone IS NOT NULL AND btrim(NEW.phone) <> '' AND NEW.phone ~ '[A-Za-z]' THEN
    RAISE EXCEPTION 'phone must not contain letters' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.reject_invalid_staff_fields() FROM PUBLIC, anon, authenticated;

DO $staff$
BEGIN
  IF to_regclass('public.users') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'DROP TRIGGER IF EXISTS crm_reject_invalid_staff_fields ON public.users';
  EXECUTE 'CREATE TRIGGER crm_reject_invalid_staff_fields
    BEFORE INSERT OR UPDATE OF phone, commission_rate ON public.users
    FOR EACH ROW
    EXECUTE FUNCTION crm_private.reject_invalid_staff_fields()';
END
$staff$;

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

DO $branch$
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
$branch$;
