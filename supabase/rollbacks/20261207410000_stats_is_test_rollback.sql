-- Removes only the statistics flag added by 20261207410000.
-- Does not drop other columns and does not delete rows.

DO $drop_is_test$
BEGIN
  IF to_regclass('public.leads') IS NOT NULL THEN
    EXECUTE 'alter table public.leads drop column if exists is_test';
  END IF;
  IF to_regclass('public.expenses') IS NOT NULL THEN
    EXECUTE 'alter table public.expenses drop column if exists is_test';
  END IF;
END
$drop_is_test$;
