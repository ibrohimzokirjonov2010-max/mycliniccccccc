-- Put secrets back into clinics.logo for rows that were copied, then drop
-- the private table and the service_role RPCs. Clinics that were never
-- copied are not rewritten.

DO $back$
DECLARE
  rec record;
  raw text;
  ext jsonb := '{}'::jsonb;
  logo_rest text;
BEGIN
  IF to_regclass('crm_private.clinic_secrets') IS NULL OR to_regclass('public.clinics') IS NULL THEN
    RETURN;
  END IF;
  FOR rec IN SELECT * FROM crm_private.clinic_secrets LOOP
    SELECT logo INTO raw FROM public.clinics WHERE id = rec.clinic_id;
    IF NOT FOUND THEN
      CONTINUE;
    END IF;
    raw := COALESCE(raw, '');
    IF raw LIKE '[EXT]%' AND position('[/EXT]' in raw) > 6 THEN
      BEGIN
        ext := substring(raw from 6 for position('[/EXT]' in raw) - 6)::jsonb;
      EXCEPTION WHEN others THEN
        ext := '{}'::jsonb;
      END;
      logo_rest := substring(raw from position('[/EXT]' in raw) + 6);
    ELSE
      ext := '{}'::jsonb;
      logo_rest := raw;
    END IF;
    IF NULLIF(btrim(COALESCE(rec.api_key, '')), '') IS NOT NULL THEN
      ext := ext || jsonb_build_object('api_key', rec.api_key);
    END IF;
    IF NULLIF(btrim(COALESCE(rec.license_key, '')), '') IS NOT NULL THEN
      ext := ext || jsonb_build_object('license_key', rec.license_key);
    END IF;
    IF NULLIF(btrim(COALESCE(rec.payme_merchant_id, '')), '') IS NOT NULL THEN
      ext := ext || jsonb_build_object('payme_merchant_id', rec.payme_merchant_id);
    END IF;
    IF NULLIF(btrim(COALESCE(rec.click_service_id, '')), '') IS NOT NULL THEN
      ext := ext || jsonb_build_object('click_service_id', rec.click_service_id);
    END IF;
    IF NULLIF(btrim(COALESCE(rec.click_merchant_id, '')), '') IS NOT NULL THEN
      ext := ext || jsonb_build_object('click_merchant_id', rec.click_merchant_id);
    END IF;
    IF NULLIF(btrim(COALESCE(rec.card_token, '')), '') IS NOT NULL THEN
      ext := ext || jsonb_build_object('card_token', rec.card_token);
    END IF;
    UPDATE public.clinics
      SET logo = CASE
        WHEN ext = '{}'::jsonb THEN logo_rest
        ELSE '[EXT]' || ext::text || '[/EXT]' || logo_rest
      END
      WHERE id = rec.clinic_id;
  END LOOP;
END
$back$;

DROP FUNCTION IF EXISTS public.set_clinic_webhook_key(text, text);
DROP FUNCTION IF EXISTS public.get_clinic_secret(text);
DROP FUNCTION IF EXISTS public.get_clinic_by_webhook_key(text);
DROP TABLE IF EXISTS crm_private.clinic_secrets;

NOTIFY pgrst, 'reload schema';
