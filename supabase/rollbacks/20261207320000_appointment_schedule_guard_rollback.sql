-- Undo the appointment schedule trigger and the override column.
-- Does not delete appointment rows.

DROP TRIGGER IF EXISTS crm_reject_appointment_outside_schedule ON public.appointments;
DROP FUNCTION IF EXISTS crm_private.reject_appointment_outside_schedule();
DROP FUNCTION IF EXISTS crm_private.appointment_schedule_problem(jsonb, text, text);
DROP FUNCTION IF EXISTS crm_private.user_working_hours(text);
ALTER TABLE public.appointments DROP COLUMN IF EXISTS schedule_override;

NOTIFY pgrst, 'reload schema';
