-- Implant passport fields the app already sends.
--
-- Canonical money column is price (numeric). Uzbek "narxi" is the same
-- concept and is NOT a second column: the client writes it into price.
-- Existing cost values and [TECH_DATA] notes are copied into the new
-- columns only where the new column is still null. Notes and cost are
-- left in place. No row is deleted.
--
-- public.implants already has table privileges for authenticated, so the
-- new columns are included. NOTIFY refreshes the PostgREST schema cache
-- (PGRST204 until that happens).
-- Rollback: supabase/rollbacks/20261205100000_implant_passport_columns_rollback.sql

ALTER TABLE public.implants
  ADD COLUMN IF NOT EXISTS price numeric,
  ADD COLUMN IF NOT EXISTS incomplete_data boolean,
  ADD COLUMN IF NOT EXISTS needs_fill boolean,
  ADD COLUMN IF NOT EXISTS service_name text,
  ADD COLUMN IF NOT EXISTS service_custom text,
  ADD COLUMN IF NOT EXISTS services_list jsonb,
  ADD COLUMN IF NOT EXISTS tooth_data_map jsonb;

COMMENT ON COLUMN public.implants.price IS
  'Canonical implant price. Client field narxi maps here. cost is legacy.';

DO $backfill$
DECLARE
  rec record;
  blob jsonb;
  end_at int;
  v_price numeric;
  v_name text;
  v_custom text;
  v_services jsonb;
  v_map jsonb;
  v_incomplete boolean;
  v_needs boolean;
BEGIN
  IF to_regclass('public.implants') IS NULL THEN
    RETURN;
  END IF;

  FOR rec IN
    SELECT id, notes, cost, price, service_name, service_custom,
           services_list, tooth_data_map, incomplete_data, needs_fill
    FROM public.implants
  LOOP
    blob := NULL;
    IF rec.notes IS NOT NULL AND left(rec.notes, 11) = '[TECH_DATA]' THEN
      end_at := position('[END_TECH]' IN rec.notes);
      IF end_at >= 12 THEN
        BEGIN
          blob := substring(rec.notes FROM 12 FOR end_at - 12)::jsonb;
        EXCEPTION WHEN OTHERS THEN
          blob := NULL;
        END;
      END IF;
    END IF;

    v_price := NULL;
    IF blob IS NOT NULL AND NULLIF(btrim(blob->>'price'), '') IS NOT NULL THEN
      BEGIN
        v_price := replace(replace(btrim(blob->>'price'), ' ', ''), '''', '')::numeric;
      EXCEPTION WHEN OTHERS THEN
        v_price := NULL;
      END;
    END IF;
    IF v_price IS NULL AND blob IS NOT NULL AND NULLIF(btrim(blob->>'narxi'), '') IS NOT NULL THEN
      BEGIN
        v_price := replace(replace(btrim(blob->>'narxi'), ' ', ''), '''', '')::numeric;
      EXCEPTION WHEN OTHERS THEN
        v_price := NULL;
      END;
    END IF;
    IF v_price IS NULL AND rec.cost IS NOT NULL AND rec.cost <> 0 THEN
      v_price := rec.cost;
    END IF;

    v_name := NULL;
    v_custom := NULL;
    v_services := NULL;
    v_map := NULL;
    v_incomplete := NULL;
    v_needs := NULL;
    IF blob IS NOT NULL THEN
      v_name := NULLIF(btrim(blob->>'service_name'), '');
      v_custom := NULLIF(btrim(blob->>'service_custom'), '');
      IF jsonb_typeof(blob->'services_list') = 'array' THEN
        v_services := blob->'services_list';
      END IF;
      IF jsonb_typeof(blob->'tooth_data_map') = 'object' THEN
        v_map := blob->'tooth_data_map';
      END IF;
      IF blob ? 'incomplete_data' THEN
        v_incomplete := lower(blob->>'incomplete_data') IN ('true', 't', '1');
      END IF;
      IF blob ? 'needs_fill' THEN
        v_needs := lower(blob->>'needs_fill') IN ('true', 't', '1');
      END IF;
    END IF;

    UPDATE public.implants
    SET
      price = COALESCE(price, v_price),
      service_name = COALESCE(service_name, v_name),
      service_custom = COALESCE(service_custom, v_custom),
      services_list = COALESCE(services_list, v_services),
      tooth_data_map = COALESCE(tooth_data_map, v_map),
      incomplete_data = COALESCE(incomplete_data, v_incomplete),
      needs_fill = COALESCE(needs_fill, v_needs)
    WHERE id = rec.id
      AND (
        (price IS NULL AND v_price IS NOT NULL)
        OR (service_name IS NULL AND v_name IS NOT NULL)
        OR (service_custom IS NULL AND v_custom IS NOT NULL)
        OR (services_list IS NULL AND v_services IS NOT NULL)
        OR (tooth_data_map IS NULL AND v_map IS NOT NULL)
        OR (incomplete_data IS NULL AND v_incomplete IS NOT NULL)
        OR (needs_fill IS NULL AND v_needs IS NOT NULL)
      );
  END LOOP;
END
$backfill$;

NOTIFY pgrst, 'reload schema';
