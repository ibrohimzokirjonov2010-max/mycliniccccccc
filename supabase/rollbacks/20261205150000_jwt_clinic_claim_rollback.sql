-- Rollback for 20261205150000_jwt_clinic_claim.sql.
-- Restores jwt_clinic_id() to the app_metadata-only read and drops the hook.
-- Disable the hook in Authentication → Hooks before running this.

CREATE OR REPLACE FUNCTION crm_private.jwt_clinic_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm_private, public
AS $fn$
  SELECT NULLIF(btrim(auth.jwt() -> 'app_metadata' ->> 'clinic_id'), '');
$fn$;

DROP FUNCTION IF EXISTS public.custom_access_token_hook(jsonb);
