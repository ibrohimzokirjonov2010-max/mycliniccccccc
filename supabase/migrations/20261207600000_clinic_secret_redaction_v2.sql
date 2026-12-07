-- Move webhook and payment secrets out of clinics.logo.
-- Replaces the unapplied 20261207330000 file. Do not run that file.
--
-- Only a clinic whose [EXT] block has a non-empty secret is updated.
-- A logo with no secret (including TEST qa_test_1811 and demo_clinic) is
-- not rewritten, so its bytes stay as they are.
--
-- crm_private is not added to the Data API. anon and authenticated cannot
-- read the table. service_role reaches it only through the public RPCs
-- below (PostgREST), which are SECURITY DEFINER and granted to
-- service_role alone. The server reads those RPCs first and falls back
-- to clinics.logo when the functions are not installed yet.
--
-- Rollback: supabase/rollbacks/20261207600000_clinic_secret_redaction_v2_rollback.sql

CREATE SCHEMA IF NOT EXISTS crm_private;

CREATE TABLE IF NOT EXISTS crm_private.clinic_secrets (
  clinic_id text PRIMARY KEY,
  api_key text,
  license_key text,
  payme_merchant_id text,
  click_service_id text,
  click_merchant_id text,
  card_token text
);

ALTER TABLE crm_private.clinic_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_private.clinic_secrets FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE crm_private.clinic_secrets FROM PUBLIC, anon, authenticated, service_role;

CREATE INDEX IF NOT EXISTS clinic_secrets_api_key_idx
  ON crm_private.clinic_secrets (api_key)
  WHERE api_key IS NOT NULL;

-- Shared webhook keys exist. A key that matches more than one clinic
-- returns null so the caller cannot pick a clinic by key alone.
CREATE OR REPLACE FUNCTION public.get_clinic_by_webhook_key(key text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, crm_private, public
AS $fn$
DECLARE
  given text := btrim(COALESCE(key, ''));
  found jsonb;
  matches integer;
BEGIN
  IF given = '' THEN
    RETURN NULL;
  END IF;
  SELECT count(*) INTO matches
  FROM crm_private.clinic_secrets AS s
  WHERE s.api_key IS NOT NULL AND s.api_key = given;
  IF matches <> 1 THEN
    RETURN NULL;
  END IF;
  SELECT jsonb_build_object(
    'id', c.id,
    'status', c.status,
    'plan', c.plan,
    'api_key', s.api_key
  )
  INTO found
  FROM crm_private.clinic_secrets AS s
  JOIN public.clinics AS c ON c.id = s.clinic_id
  WHERE s.api_key = given
  LIMIT 1;
  RETURN found;
END
$fn$;

REVOKE ALL ON FUNCTION public.get_clinic_by_webhook_key(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_clinic_by_webhook_key(text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_clinic_secret(clinic_id text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, crm_private, public
AS $fn$
DECLARE
  wanted text := btrim(COALESCE(clinic_id, ''));
  found jsonb;
BEGIN
  IF wanted = '' THEN
    RETURN NULL;
  END IF;
  SELECT jsonb_build_object(
    'api_key', s.api_key,
    'license_key', s.license_key,
    'payme_merchant_id', s.payme_merchant_id,
    'click_service_id', s.click_service_id,
    'click_merchant_id', s.click_merchant_id,
    'card_token', s.card_token
  )
  INTO found
  FROM crm_private.clinic_secrets AS s
  WHERE s.clinic_id = wanted;
  RETURN found;
END
$fn$;

REVOKE ALL ON FUNCTION public.get_clinic_secret(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_clinic_secret(text) TO service_role;

CREATE OR REPLACE FUNCTION public.set_clinic_webhook_key(clinic_id text, api_key text)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, crm_private, public
AS $fn$
DECLARE
  wanted text := btrim(COALESCE(clinic_id, ''));
  given text := btrim(COALESCE(api_key, ''));
BEGIN
  IF wanted = '' OR given = '' THEN
    RETURN false;
  END IF;
  IF to_regclass('public.clinics') IS NULL THEN
    RETURN false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.clinics AS c WHERE c.id = wanted) THEN
    RETURN false;
  END IF;
  INSERT INTO crm_private.clinic_secrets AS s (clinic_id, api_key)
  VALUES (wanted, given)
  ON CONFLICT ON CONSTRAINT clinic_secrets_pkey DO UPDATE SET api_key = EXCLUDED.api_key;
  RETURN true;
END
$fn$;

REVOKE ALL ON FUNCTION public.set_clinic_webhook_key(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_clinic_webhook_key(text, text) TO service_role;

DO $move$
DECLARE
  rec record;
  raw text;
  ext_json text;
  ext jsonb;
  logo_rest text;
  api_key text;
  license_key text;
  payme_merchant_id text;
  click_service_id text;
  click_merchant_id text;
  card_token text;
BEGIN
  IF to_regclass('public.clinics') IS NULL THEN
    RETURN;
  END IF;
  FOR rec IN
    SELECT id, logo
    FROM public.clinics
    WHERE logo LIKE '[EXT]%' AND position('[/EXT]' in logo) > 6
  LOOP
    raw := rec.logo;
    ext_json := substring(raw from 6 for position('[/EXT]' in raw) - 6);
    BEGIN
      ext := ext_json::jsonb;
    EXCEPTION WHEN others THEN
      CONTINUE;
    END;
    IF ext IS NULL OR jsonb_typeof(ext) <> 'object' THEN
      CONTINUE;
    END IF;

    api_key := NULLIF(btrim(COALESCE(ext->>'api_key', '')), '');
    license_key := NULLIF(btrim(COALESCE(ext->>'license_key', '')), '');
    payme_merchant_id := NULLIF(btrim(COALESCE(ext->>'payme_merchant_id', '')), '');
    click_service_id := NULLIF(btrim(COALESCE(ext->>'click_service_id', '')), '');
    click_merchant_id := NULLIF(btrim(COALESCE(ext->>'click_merchant_id', '')), '');
    card_token := NULLIF(btrim(COALESCE(ext->>'card_token', '')), '');

    IF api_key IS NULL
       AND license_key IS NULL
       AND payme_merchant_id IS NULL
       AND click_service_id IS NULL
       AND click_merchant_id IS NULL
       AND card_token IS NULL THEN
      CONTINUE;
    END IF;

    INSERT INTO crm_private.clinic_secrets AS s (
      clinic_id, api_key, license_key, payme_merchant_id, click_service_id, click_merchant_id, card_token
    ) VALUES (
      rec.id, api_key, license_key, payme_merchant_id, click_service_id, click_merchant_id, card_token
    )
    ON CONFLICT (clinic_id) DO UPDATE SET
      api_key = COALESCE(EXCLUDED.api_key, s.api_key),
      license_key = COALESCE(EXCLUDED.license_key, s.license_key),
      payme_merchant_id = COALESCE(EXCLUDED.payme_merchant_id, s.payme_merchant_id),
      click_service_id = COALESCE(EXCLUDED.click_service_id, s.click_service_id),
      click_merchant_id = COALESCE(EXCLUDED.click_merchant_id, s.click_merchant_id),
      card_token = COALESCE(EXCLUDED.card_token, s.card_token);

    ext := ext - 'api_key' - 'license_key' - 'payme_merchant_id'
      - 'click_service_id' - 'click_merchant_id' - 'card_token';
    logo_rest := substring(raw from position('[/EXT]' in raw) + 6);
    UPDATE public.clinics
      SET logo = CASE
        WHEN ext = '{}'::jsonb THEN logo_rest
        ELSE '[EXT]' || ext::text || '[/EXT]' || logo_rest
      END
      WHERE id = rec.id;
  END LOOP;
END
$move$;

NOTIFY pgrst, 'reload schema';
