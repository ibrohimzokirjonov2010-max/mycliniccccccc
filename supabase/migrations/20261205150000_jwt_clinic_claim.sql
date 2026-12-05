-- A refreshed phone access token can omit app_metadata.clinic_id.
-- crm_private.jwt_clinic_id() then returns null, and the clinics SELECT
-- matches no row. Also accept a top-level clinic_id claim, and copy the
-- Auth user's stored app_metadata into every newly issued access token,
-- including token_refresh.
--
-- The hook does nothing until it is selected in
-- Authentication → Hooks → Customize Access Token.
-- Rollback: supabase/rollbacks/20261205150000_jwt_clinic_claim_rollback.sql

CREATE OR REPLACE FUNCTION crm_private.jwt_clinic_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm_private, public
AS $fn$
  SELECT NULLIF(btrim(COALESCE(
    auth.jwt() -> 'app_metadata' ->> 'clinic_id',
    auth.jwt() ->> 'clinic_id'
  )), '');
$fn$;

CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $fn$
DECLARE
  claims jsonb := coalesce(event->'claims', '{}'::jsonb);
  meta jsonb := coalesce(claims->'app_metadata', '{}'::jsonb);
  stored jsonb;
BEGIN
  IF coalesce(meta->>'clinic_id', '') = '' AND coalesce(event->>'user_id', '') <> '' THEN
    SELECT raw_app_meta_data INTO stored
    FROM auth.users
    WHERE id = (event->>'user_id')::uuid;
    IF stored IS NOT NULL THEN
      meta := stored || meta;
      claims := jsonb_set(claims, '{app_metadata}', meta, true);
    END IF;
  END IF;
  IF coalesce(meta->>'clinic_id', '') <> '' THEN
    claims := jsonb_set(claims, '{clinic_id}', to_jsonb(meta->>'clinic_id'), true);
  END IF;
  RETURN jsonb_set(event, '{claims}', claims, true);
END;
$fn$;

REVOKE ALL ON FUNCTION public.custom_access_token_hook(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) TO supabase_auth_admin;
GRANT USAGE ON SCHEMA public TO supabase_auth_admin;
