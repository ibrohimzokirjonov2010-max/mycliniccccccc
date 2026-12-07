-- Payment clocks are instants. If a column is still "timestamp without time zone",
-- store it as timestamptz without moving the clock: the digits stay the UTC reading
-- they already had. Columns that are already timestamptz are left untouched.
-- Existing rows are not shifted by ±5 hours.
-- Rollback: supabase/rollbacks/20261207200000_payment_timestamptz_rollback.sql

DO $payment_timestamptz$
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
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'payments'
        AND column_name = col
        AND data_type = 'timestamp without time zone'
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.payments ALTER COLUMN %I TYPE timestamptz USING %I AT TIME ZONE ''UTC''',
        col,
        col
      );
      EXECUTE format(
        'COMMENT ON COLUMN public.payments.%I IS %L',
        col,
        'timestamptz; converted from timestamp without time zone by 20261207200000 without shifting the stored clock'
      );
    END IF;
  END LOOP;
END
$payment_timestamptz$;
