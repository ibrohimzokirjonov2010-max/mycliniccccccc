-- 07.12 hotfix: the app (#88 item 32) reads and writes clinics.address,
-- but the column was never created. Every select that names it returned
-- 400 / 42703 (Settings save, telegram reminder clinic lookup).
-- Nullable text, no backfill, no row is updated or deleted. anon is not granted.
-- Rollback: supabase/rollbacks/20261207550000_clinic_address_rollback.sql

ALTER TABLE public.clinics
  ADD COLUMN IF NOT EXISTS address text;

GRANT SELECT (address), INSERT (address), UPDATE (address)
  ON public.clinics TO authenticated;

NOTIFY pgrst, 'reload schema';
