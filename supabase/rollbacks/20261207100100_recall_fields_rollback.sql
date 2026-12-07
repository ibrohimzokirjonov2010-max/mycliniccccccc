-- Rollback for 20261207100100_recall_fields.sql
-- Drops the columns this migration added. Rows stay.

DROP INDEX IF EXISTS public.recalls_clinic_doctor_idx;

ALTER TABLE public.recalls
  DROP COLUMN IF EXISTS treatment_type,
  DROP COLUMN IF EXISTS telegram_chat_id,
  DROP COLUMN IF EXISTS start_date,
  DROP COLUMN IF EXISTS send_telegram,
  DROP COLUMN IF EXISTS send_sms,
  DROP COLUMN IF EXISTS recall_time,
  DROP COLUMN IF EXISTS recall_rule,
  DROP COLUMN IF EXISTS reason,
  DROP COLUMN IF EXISTS phone,
  DROP COLUMN IF EXISTS doctor_id;

NOTIFY pgrst, 'reload schema';
