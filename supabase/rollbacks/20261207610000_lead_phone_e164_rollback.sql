-- Restore the +998-only lead phone check. Does not rewrite lead rows.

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

NOTIFY pgrst, 'reload schema';
