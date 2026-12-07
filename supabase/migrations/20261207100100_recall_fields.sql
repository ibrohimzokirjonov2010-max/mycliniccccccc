-- Recalls the app lists and saves. The doctor list filters doctor_id.
-- The form writes phone, reason, recall_rule, recall_time, send_sms,
-- send_telegram, start_date, telegram_chat_id, and treatment_type.
-- None of those columns existed, so the list was 400 and each save
-- stripped one column and tried again.
-- New columns are nullable. Booleans default to false for new rows only.
-- Existing rows are not updated or deleted. anon is not granted.
-- Rollback: supabase/rollbacks/20261207100100_recall_fields_rollback.sql

ALTER TABLE public.recalls
  ADD COLUMN IF NOT EXISTS doctor_id text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS reason text,
  ADD COLUMN IF NOT EXISTS recall_rule text,
  ADD COLUMN IF NOT EXISTS recall_time text,
  ADD COLUMN IF NOT EXISTS send_sms boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS send_telegram boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS start_date date,
  ADD COLUMN IF NOT EXISTS telegram_chat_id text,
  ADD COLUMN IF NOT EXISTS treatment_type text;

COMMENT ON COLUMN public.recalls.doctor_id IS
  'Staff user id. Doctors load their own recalls with this column.';

CREATE INDEX IF NOT EXISTS recalls_clinic_doctor_idx
  ON public.recalls (clinic_id, doctor_id);

GRANT SELECT (doctor_id, phone, reason, recall_rule, recall_time, send_sms, send_telegram, start_date, telegram_chat_id, treatment_type),
      INSERT (doctor_id, phone, reason, recall_rule, recall_time, send_sms, send_telegram, start_date, telegram_chat_id, treatment_type),
      UPDATE (doctor_id, phone, reason, recall_rule, recall_time, send_sms, send_telegram, start_date, telegram_chat_id, treatment_type)
  ON public.recalls TO authenticated;

NOTIFY pgrst, 'reload schema';
