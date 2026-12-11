DROP INDEX IF EXISTS public.users_clinic_username_lower_uidx;
ALTER TABLE public.users DROP COLUMN IF EXISTS city;
NOTIFY pgrst, 'reload schema';
