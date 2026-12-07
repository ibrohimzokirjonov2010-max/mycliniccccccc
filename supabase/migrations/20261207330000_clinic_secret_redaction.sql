-- Move webhook and payment secrets out of clinics.logo.
-- Authenticated clients select logo, so a secret stored in that text
-- was sent to every staff member. The values move to crm_private and
-- are removed from the logo blob. No clinic row is deleted.
-- Rollback: supabase/rollbacks/20261207330000_clinic_secret_redaction_rollback.sql

CREATE TABLE IF NOT EXISTS crm_private.clinic_secrets (
  clinic_id text PRIMARY KEY,
  api_key text,
  license_key text,
  payme_merchant_id text,
  click_service_id text,
  click_merchant_id text,
  card_token text
);

REVOKE ALL ON TABLE crm_private.clinic_secrets FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION crm_private.redact_clinic_logo(p_logo text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = crm_private, public
AS $fn$
DECLARE
  raw text := COALESCE(p_logo, '');
  ext_json text;
  ext jsonb;
  logo_rest text;
  keys text[] := ARRAY['api_key','license_key','payme_merchant_id','click_service_id','click_merchant_id','card_token'];
  k text;
BEGIN
  IF raw !~ '^\[EXT\]' THEN
    RETURN raw;
  END IF;
  IF position('[/EXT]' in raw) = 0 THEN
    RETURN raw;
  END IF;
  ext_json := substring(raw from 6 for position('[/EXT]' in raw) - 6);
  logo_rest := substring(raw from position('[/EXT]' in raw) + 6);
  BEGIN
    ext := ext_json::jsonb;
  EXCEPTION WHEN others THEN
    RETURN raw;
  END;
  FOREACH k IN ARRAY keys LOOP
    ext := ext - k;
  END LOOP;
  IF ext = '{}'::jsonb THEN
    RETURN logo_rest;
  END IF;
  RETURN '[EXT]' || ext::text || '[/EXT]' || logo_rest;
END
$fn$;

DO $move$
DECLARE
  rec record;
  raw text;
  ext_json text;
  ext jsonb;
BEGIN
  IF to_regclass('public.clinics') IS NULL THEN
    RETURN;
  END IF;
  FOR rec IN SELECT id, logo FROM public.clinics WHERE logo LIKE '[EXT]%' LOOP
    raw := rec.logo;
    ext_json := substring(raw from 6 for position('[/EXT]' in raw) - 6);
    BEGIN
      ext := ext_json::jsonb;
    EXCEPTION WHEN others THEN
      CONTINUE;
    END;
    INSERT INTO crm_private.clinic_secrets AS s (
      clinic_id, api_key, license_key, payme_merchant_id, click_service_id, click_merchant_id, card_token
    ) VALUES (
      rec.id,
      NULLIF(ext->>'api_key', ''),
      NULLIF(ext->>'license_key', ''),
      NULLIF(ext->>'payme_merchant_id', ''),
      NULLIF(ext->>'click_service_id', ''),
      NULLIF(ext->>'click_merchant_id', ''),
      NULLIF(ext->>'card_token', '')
    )
    ON CONFLICT (clinic_id) DO UPDATE SET
      api_key = COALESCE(EXCLUDED.api_key, s.api_key),
      license_key = COALESCE(EXCLUDED.license_key, s.license_key),
      payme_merchant_id = COALESCE(EXCLUDED.payme_merchant_id, s.payme_merchant_id),
      click_service_id = COALESCE(EXCLUDED.click_service_id, s.click_service_id),
      click_merchant_id = COALESCE(EXCLUDED.click_merchant_id, s.click_merchant_id),
      card_token = COALESCE(EXCLUDED.card_token, s.card_token);
    UPDATE public.clinics
      SET logo = crm_private.redact_clinic_logo(logo)
      WHERE id = rec.id;
  END LOOP;
END
$move$;
