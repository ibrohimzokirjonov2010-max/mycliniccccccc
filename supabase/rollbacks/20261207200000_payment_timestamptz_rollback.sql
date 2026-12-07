-- Inverse of 20261207200000_payment_timestamptz.sql.
-- Converts back only columns this migration marked. Timestamps that were already
-- timestamptz before that migration are not touched. The stored clock is not shifted.

DO $payment_timestamptz_rollback$
DECLARE
  col text;
BEGIN
  IF to_regclass('public.payments') IS NULL THEN
    RETURN;
  END IF;
  FOREACH col IN ARRAY ARRAY['date', 'created_date', 'created_at', 'updated_date']
  LOOP
    IF EXISTS (
      SELECT 1
      FROM pg_catalog.pg_description d
      JOIN pg_catalog.pg_attribute a ON a.attrelid = d.objoid AND a.attnum = d.objsubid
      JOIN pg_catalog.pg_class c ON c.oid = d.objoid
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = 'payments'
        AND a.attname = col
        AND d.description LIKE 'timestamptz; converted from timestamp without time zone by 20261207200000%'
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.payments ALTER COLUMN %I TYPE timestamp WITHOUT TIME ZONE USING %I AT TIME ZONE ''UTC''',
        col,
        col
      );
      EXECUTE format('COMMENT ON COLUMN public.payments.%I IS NULL', col);
    END IF;
  END LOOP;
END
$payment_timestamptz_rollback$;
