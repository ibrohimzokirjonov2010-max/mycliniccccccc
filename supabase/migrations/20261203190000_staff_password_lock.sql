-- ============================================================================
-- Staff passwords leave the public API.
--
-- public.users.password and any password copied into users.notes were readable
-- by the signed-in clinic (Settings → Staff loads notes). This migration:
--   * keeps the hash in crm_private.user_passwords (service_role only)
--   * clears the public column
--   * strips password keys from notes
--   * grants authenticated every users column except password
-- It does not disable RLS and does not grant the table to anon.
-- Login reads the hash through public.crm_user_password_hash (service_role).
-- Apply on the CRM project only. Do not run this on StomaHub.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS crm_private;
REVOKE ALL ON SCHEMA crm_private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA crm_private TO service_role;

CREATE TABLE IF NOT EXISTS crm_private.user_passwords (
  user_id text PRIMARY KEY,
  password_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE crm_private.user_passwords ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE crm_private.user_passwords FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE crm_private.user_passwords TO service_role;

CREATE OR REPLACE FUNCTION crm_private.scrub_user_notes(raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = crm_private, public
AS $fn$
DECLARE
  end_at int;
  blob jsonb;
  rest text;
  key text;
BEGIN
  IF raw IS NULL OR left(raw, 11) <> '[TECH_DATA]' THEN
    RETURN raw;
  END IF;
  end_at := position('[END_TECH]' in raw);
  IF end_at < 12 THEN
    RETURN raw;
  END IF;
  BEGIN
    blob := substring(raw from 12 for end_at - 12)::jsonb;
  EXCEPTION WHEN OTHERS THEN
    RETURN raw;
  END;
  IF blob IS NULL OR jsonb_typeof(blob) <> 'object' THEN
    RETURN raw;
  END IF;
  FOREACH key IN ARRAY ARRAY['password', 'password_hash', 'parol', 'pwd'] LOOP
    blob := blob - key;
  END LOOP;
  rest := substring(raw from end_at + 10);
  RETURN '[TECH_DATA]' || blob::text || '[END_TECH]' || rest;
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.scrub_user_notes(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION crm_private.scrub_user_notes_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm_private, public
AS $fn$
BEGIN
  NEW.notes := crm_private.scrub_user_notes(NEW.notes);
  RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.scrub_user_notes_trigger() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION crm_private.capture_user_password()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm_private, public
AS $fn$
BEGIN
  IF NEW.id IS NOT NULL AND coalesce(NEW.password, '') <> '' THEN
    INSERT INTO crm_private.user_passwords (user_id, password_hash, updated_at)
    VALUES (NEW.id, NEW.password, now())
    ON CONFLICT (user_id) DO UPDATE
      SET password_hash = EXCLUDED.password_hash,
          updated_at = now();
    NEW.password := '';
  END IF;
  RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION crm_private.capture_user_password() FROM PUBLIC, anon, authenticated;

-- Drop older password triggers so a "clear the column" update cannot
-- overwrite the private hash with an empty string. Keep the length check.
DO $drop_old$
DECLARE
  r record;
BEGIN
  IF to_regclass('public.users') IS NULL THEN
    RETURN;
  END IF;
  FOR r IN
    SELECT t.tgname
    FROM pg_trigger t
    WHERE t.tgrelid = 'public.users'::regclass
      AND NOT t.tgisinternal
      AND t.tgname ILIKE '%password%'
      AND t.tgname <> 'crm_reject_short_password'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.users', r.tgname);
  END LOOP;
END
$drop_old$;

DO $backfill$
BEGIN
  IF to_regclass('public.users') IS NULL THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'password'
  ) THEN
    INSERT INTO crm_private.user_passwords (user_id, password_hash, updated_at)
    SELECT u.id, u.password, now()
    FROM public.users u
    WHERE u.id IS NOT NULL
      AND coalesce(u.password, '') <> ''
    ON CONFLICT (user_id) DO UPDATE
      SET password_hash = EXCLUDED.password_hash,
          updated_at = now();

    UPDATE public.users
    SET password = ''
    WHERE coalesce(password, '') <> '';

    BEGIN
      EXECUTE 'ALTER TABLE public.users ALTER COLUMN password SET DEFAULT ''''';
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'notes'
  ) THEN
    UPDATE public.users
    SET notes = crm_private.scrub_user_notes(notes)
    WHERE notes LIKE '[TECH_DATA]%password%'
       OR notes LIKE '[TECH_DATA]%parol%'
       OR notes LIKE '[TECH_DATA]%password_hash%';
  END IF;
END
$backfill$;

DO $triggers$
BEGIN
  IF to_regclass('public.users') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'DROP TRIGGER IF EXISTS crm_scrub_user_secret_notes ON public.users';
  EXECUTE 'CREATE TRIGGER crm_scrub_user_secret_notes
    BEFORE INSERT OR UPDATE ON public.users
    FOR EACH ROW
    EXECUTE FUNCTION crm_private.scrub_user_notes_trigger()';

  -- Named so it runs after crm_reject_short_password (alphabetical BEFORE order).
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'password'
  ) THEN
    EXECUTE 'DROP TRIGGER IF EXISTS crm_store_user_password ON public.users';
    EXECUTE 'CREATE TRIGGER crm_store_user_password
      BEFORE INSERT OR UPDATE OF password ON public.users
      FOR EACH ROW
      EXECUTE FUNCTION crm_private.capture_user_password()';
  END IF;
END
$triggers$;

CREATE OR REPLACE FUNCTION public.crm_user_password_hash(p_user_id text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm_private, public
AS $fn$
  SELECT p.password_hash
  FROM crm_private.user_passwords p
  WHERE p.user_id = p_user_id
  LIMIT 1;
$fn$;

REVOKE ALL ON FUNCTION public.crm_user_password_hash(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crm_user_password_hash(text) TO service_role;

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
  EXECUTE 'REVOKE ALL ON TABLE public.users FROM PUBLIC, anon, authenticated';
  EXECUTE format('GRANT SELECT (%s) ON TABLE public.users TO authenticated', cols);
  EXECUTE format('GRANT INSERT (%s) ON TABLE public.users TO authenticated', cols);
  EXECUTE format('GRANT UPDATE (%s) ON TABLE public.users TO authenticated', cols);
  EXECUTE 'GRANT DELETE ON TABLE public.users TO authenticated';
END
$column_grants$;

NOTIFY pgrst, 'reload schema';
