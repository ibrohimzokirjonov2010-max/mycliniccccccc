-- Lead phone must be a +998 number on insert and when the phone changes.
-- Existing rows are not rewritten. A later edit that leaves the phone
-- unchanged is allowed, even if that stored phone is short or has letters.
-- Lead DELETE is limited to clinic owner and admin. Doctors keep select
-- and update. No lead rows are deleted by this migration.
-- Rollback: supabase/rollbacks/20261207310000_lead_phone_and_delete_rollback.sql

CREATE OR REPLACE FUNCTION crm_private.jwt_crm_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm_private, public
AS $fn$
  SELECT NULLIF(lower(btrim(COALESCE(
    auth.jwt() -> 'app_metadata' ->> 'crm_role',
    auth.jwt() ->> 'crm_role'
  ))), '');
$fn$;

REVOKE ALL ON FUNCTION crm_private.jwt_crm_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION crm_private.jwt_crm_role() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION crm_private.reject_invalid_lead_phone()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = crm_private, public
AS $fn$
DECLARE
  digits text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.phone IS NOT DISTINCT FROM OLD.phone THEN
    RETURN NEW;
  END IF;

  -- Blank stays blank. Only a phone that is being written is checked,
  -- so a row created without a number is not rejected.
  IF NEW.phone IS NULL OR btrim(NEW.phone) = '' THEN
    RETURN NEW;
  END IF;

  IF NEW.phone ~ '[A-Za-z]' THEN
    RAISE EXCEPTION 'lead phone must not contain letters' USING ERRCODE = '23514';
  END IF;

  digits := regexp_replace(NEW.phone, '\D', '', 'g');
  IF length(digits) = 9 THEN
    digits := '998' || digits;
  END IF;

  IF digits !~ '^998[0-9]{9}$' THEN
    RAISE EXCEPTION 'lead phone must be a +998 number' USING ERRCODE = '23514';
  END IF;

  NEW.phone := '+998 ' || substring(digits from 4 for 2)
    || ' ' || substring(digits from 6 for 3)
    || ' ' || substring(digits from 9 for 2)
    || ' ' || substring(digits from 11 for 2);
  RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.reject_invalid_lead_phone() FROM PUBLIC, anon, authenticated;

DO $lead_phone$
BEGIN
  IF to_regclass('public.leads') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'DROP TRIGGER IF EXISTS crm_reject_invalid_lead_phone ON public.leads';
  EXECUTE 'CREATE TRIGGER crm_reject_invalid_lead_phone
    BEFORE INSERT OR UPDATE OF phone ON public.leads
    FOR EACH ROW
    EXECUTE FUNCTION crm_private.reject_invalid_lead_phone()';
END
$lead_phone$;

DO $lead_delete$
BEGIN
  IF to_regclass('public.leads') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY';
  EXECUTE 'DROP POLICY IF EXISTS crm_leads_delete_manager ON public.leads';
  EXECUTE $sql$
    CREATE POLICY crm_leads_delete_manager ON public.leads
      AS RESTRICTIVE
      FOR DELETE
      TO authenticated
      USING (
        COALESCE(crm_private.jwt_crm_role(), '') IN ('admin', 'owner')
        OR (SELECT crm_private.is_platform_admin())
      )
  $sql$;
END
$lead_delete$;

NOTIFY pgrst, 'reload schema';
