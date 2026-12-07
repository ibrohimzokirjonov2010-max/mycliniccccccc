-- Lead phones accept any valid E.164 number, not only +998.
-- Website and Make.com leads often use a foreign number. The same rule
-- applies to every source. Empty stays empty. Letters and short garbage
-- ('abc', '12') are rejected. A 9-digit local number is still +998.
-- An update that does not change the phone is not rechecked.
-- Existing rows are not rewritten.
-- Rollback: supabase/rollbacks/20261207610000_lead_phone_e164_rollback.sql

CREATE OR REPLACE FUNCTION crm_private.reject_invalid_lead_phone()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, crm_private, public
AS $fn$
DECLARE
  digits text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.phone IS NOT DISTINCT FROM OLD.phone THEN
    RETURN NEW;
  END IF;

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

  IF length(digits) = 12 AND digits ~ '^998[0-9]{9}$' THEN
    NEW.phone := '+998 ' || substring(digits from 4 for 2)
      || ' ' || substring(digits from 6 for 3)
      || ' ' || substring(digits from 9 for 2)
      || ' ' || substring(digits from 11 for 2);
    RETURN NEW;
  END IF;

  -- E.164: leading + is stored, 8 to 15 digits, no trunk 0.
  IF length(digits) BETWEEN 8 AND 15 AND digits ~ '^[1-9][0-9]+$' THEN
    NEW.phone := '+' || digits;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'lead phone must be E.164' USING ERRCODE = '23514';
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.reject_invalid_lead_phone() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
