-- ============================================================================
-- Safe users column grants.
--
-- This file used to move password hashes and replace the live triggers
-- crm_users_password / crm_users_password_del (crm_private.to_hash). That
-- version was NOT applied to production because it would regress the hashed
-- setup already in crm_private.user_passwords. Do not put that logic back.
--
-- What this does, and all it does:
--   * revoke table-level SELECT, INSERT, and UPDATE on public.users
--     from PUBLIC, anon, and authenticated
--   * re-grant those privileges per column for every column except password
--   * ask PostgREST to reload its schema cache
-- It does not read, write, or delete rows. DELETE stays as it already is.
-- Re-running is safe: grants are applied from the columns that exist then,
-- so a later column still needs its own GRANT (see restrict_users_password_column).
-- ============================================================================

DO $column_grants$
DECLARE
  cols text;
BEGIN
  IF to_regclass('public.users') IS NULL THEN
    RETURN;
  END IF;

  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position)
    INTO cols
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'users'
    AND column_name <> 'password';

  IF cols IS NULL THEN
    RETURN;
  END IF;

  EXECUTE 'REVOKE SELECT, INSERT, UPDATE ON TABLE public.users FROM PUBLIC, anon, authenticated';
  EXECUTE format('GRANT SELECT (%s) ON TABLE public.users TO authenticated', cols);
  EXECUTE format('GRANT INSERT (%s) ON TABLE public.users TO authenticated', cols);
  EXECUTE format('GRANT UPDATE (%s) ON TABLE public.users TO authenticated', cols);
END
$column_grants$;

NOTIFY pgrst, 'reload schema';
