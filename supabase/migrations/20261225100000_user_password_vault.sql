-- Encrypted, recoverable copies of CRM login passwords.
--
-- Login still uses the bcrypt hash in crm_private.user_passwords / users.password.
-- This table stores only AES-256-GCM ciphertext produced by the CRM server.
-- The encryption key lives in CRM_PASSWORD_VAULT_KEY on the serverless function
-- and is never stored in the database or shipped to the browser.
--
-- crm_private is not on the Data API. anon and authenticated cannot read the
-- table. service_role reaches it only through the public RPCs below
-- (SECURITY DEFINER, EXECUTE granted to service_role alone).
--
-- Existing accounts have no vault row until the password is set again or the
-- user next signs in with the current password (the server then stores a copy).
--
-- Do not apply to production from this change. Rollback:
-- supabase/rollbacks/20261225100000_user_password_vault_rollback.sql

CREATE SCHEMA IF NOT EXISTS crm_private;

CREATE TABLE IF NOT EXISTS crm_private.user_password_vault (
  user_id text PRIMARY KEY,
  clinic_id text NOT NULL,
  ciphertext text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_password_vault_clinic_id_idx
  ON crm_private.user_password_vault (clinic_id);

ALTER TABLE crm_private.user_password_vault ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_private.user_password_vault FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE crm_private.user_password_vault FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS crm_private.credential_reveal_log (
  id bigserial PRIMARY KEY,
  actor_user_id text NOT NULL,
  actor_clinic_id text NOT NULL,
  target_user_id text,
  scope text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE crm_private.credential_reveal_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_private.credential_reveal_log FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE crm_private.credential_reveal_log FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE crm_private.credential_reveal_log_id_seq FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_user_password_vault(
  p_user_id text,
  p_clinic_id text,
  p_ciphertext text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, crm_private, public
AS $fn$
DECLARE
  uid text := btrim(COALESCE(p_user_id, ''));
  cid text := btrim(COALESCE(p_clinic_id, ''));
  blob text := btrim(COALESCE(p_ciphertext, ''));
BEGIN
  IF uid = '' OR cid = '' OR blob = '' OR blob NOT LIKE 'v1.%' THEN
    RETURN false;
  END IF;
  INSERT INTO crm_private.user_password_vault AS v (user_id, clinic_id, ciphertext, updated_at)
  VALUES (uid, cid, blob, now())
  ON CONFLICT (user_id) DO UPDATE
    SET clinic_id = EXCLUDED.clinic_id,
        ciphertext = EXCLUDED.ciphertext,
        updated_at = now();
  RETURN true;
END
$fn$;

CREATE OR REPLACE FUNCTION public.get_user_password_vault(p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, crm_private, public
AS $fn$
DECLARE
  uid text := btrim(COALESCE(p_user_id, ''));
  found jsonb;
BEGIN
  IF uid = '' THEN
    RETURN NULL;
  END IF;
  SELECT jsonb_build_object(
    'user_id', v.user_id,
    'clinic_id', v.clinic_id,
    'ciphertext', v.ciphertext
  )
    INTO found
  FROM crm_private.user_password_vault AS v
  WHERE v.user_id = uid;
  RETURN found;
END
$fn$;

CREATE OR REPLACE FUNCTION public.list_clinic_password_vault(p_clinic_id text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, crm_private, public
AS $fn$
DECLARE
  cid text := btrim(COALESCE(p_clinic_id, ''));
BEGIN
  IF cid = '' THEN
    RETURN '[]'::jsonb;
  END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'user_id', v.user_id,
      'clinic_id', v.clinic_id,
      'ciphertext', v.ciphertext
    ) ORDER BY v.user_id)
    FROM crm_private.user_password_vault AS v
    WHERE v.clinic_id = cid
  ), '[]'::jsonb);
END
$fn$;

CREATE OR REPLACE FUNCTION public.delete_user_password_vault(p_user_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, crm_private, public
AS $fn$
DECLARE
  uid text := btrim(COALESCE(p_user_id, ''));
BEGIN
  IF uid = '' THEN
    RETURN false;
  END IF;
  DELETE FROM crm_private.user_password_vault WHERE user_id = uid;
  RETURN true;
END
$fn$;

CREATE OR REPLACE FUNCTION public.log_credential_reveal(
  p_actor_user_id text,
  p_actor_clinic_id text,
  p_target_user_id text,
  p_scope text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, crm_private, public
AS $fn$
DECLARE
  actor_id text := btrim(COALESCE(p_actor_user_id, ''));
  clinic_id text := btrim(COALESCE(p_actor_clinic_id, ''));
  scope text := btrim(COALESCE(p_scope, ''));
BEGIN
  IF actor_id = '' OR clinic_id = '' OR scope = '' THEN
    RETURN false;
  END IF;
  INSERT INTO crm_private.credential_reveal_log (actor_user_id, actor_clinic_id, target_user_id, scope)
  VALUES (actor_id, clinic_id, NULLIF(btrim(COALESCE(p_target_user_id, '')), ''), scope);
  RETURN true;
END
$fn$;

REVOKE ALL ON FUNCTION public.set_user_password_vault(text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_user_password_vault(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_clinic_password_vault(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.delete_user_password_vault(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_credential_reveal(text, text, text, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.set_user_password_vault(text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_user_password_vault(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.list_clinic_password_vault(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.delete_user_password_vault(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.log_credential_reveal(text, text, text, text) TO service_role;

NOTIFY pgrst, 'reload schema';
