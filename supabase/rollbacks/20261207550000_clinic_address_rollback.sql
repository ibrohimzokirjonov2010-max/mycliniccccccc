-- Drops clinics.address. Any address typed after the hotfix is lost.
ALTER TABLE public.clinics DROP COLUMN IF EXISTS address;
NOTIFY pgrst, 'reload schema';
