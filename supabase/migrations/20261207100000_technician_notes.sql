-- Technicians the app saves include notes (the client packs name, phone,
-- and specialization into that column). The live table had no notes column,
-- so POST returned PGRST204 and the dialog closed without a row.
-- Nullable text. Existing rows are not updated or deleted.
-- authenticated already has table SELECT/INSERT/UPDATE/DELETE. The column
-- grant matches the branch_id style. anon is not granted.
-- Rollback: supabase/rollbacks/20261207100000_technician_notes_rollback.sql

ALTER TABLE public.technicians
  ADD COLUMN IF NOT EXISTS notes text;

COMMENT ON COLUMN public.technicians.notes IS
  'Technician note. The client also stores a [TECH_DATA] copy of the form fields here.';

GRANT SELECT (notes), INSERT (notes), UPDATE (notes)
  ON public.technicians TO authenticated;

NOTIFY pgrst, 'reload schema';
