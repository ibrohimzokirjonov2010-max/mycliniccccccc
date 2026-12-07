-- Rollback for 20261207100000_technician_notes.sql
-- Drops the notes column only. Rows stay.

ALTER TABLE public.technicians DROP COLUMN IF EXISTS notes;

NOTIFY pgrst, 'reload schema';
