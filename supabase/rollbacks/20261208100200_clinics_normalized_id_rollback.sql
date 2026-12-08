DROP TRIGGER IF EXISTS clinics_reject_id_change ON public.clinics;
DROP FUNCTION IF EXISTS public.reject_clinic_id_change();
DROP INDEX IF EXISTS public.clinics_id_norm_uidx;
