-- Statistics flag. Nullable, default false for new rows only.
-- Existing rows stay NULL. There is no UPDATE and no backfill.
-- A name that starts with TEST is still excluded in the app even when is_test is null.
-- Does not delete or rewrite any row.
-- Rollback: supabase/rollbacks/20261207410000_stats_is_test_rollback.sql

DO $add_is_test$
BEGIN
  IF to_regclass('public.leads') IS NOT NULL THEN
    EXECUTE 'alter table public.leads add column if not exists is_test boolean';
    EXECUTE 'alter table public.leads alter column is_test set default false';
    EXECUTE 'grant select (is_test), insert (is_test), update (is_test) on public.leads to authenticated';
  END IF;
  IF to_regclass('public.expenses') IS NOT NULL THEN
    EXECUTE 'alter table public.expenses add column if not exists is_test boolean';
    EXECUTE 'alter table public.expenses alter column is_test set default false';
    EXECUTE 'grant select (is_test), insert (is_test), update (is_test) on public.expenses to authenticated';
  END IF;
END
$add_is_test$;
