-- Rollback for 20261207100200_implant_and_tooth_doctor.sql
-- Drops the columns this migration added. Rows stay.
-- price and service_name are untouched.

ALTER TABLE public.implants
  DROP COLUMN IF EXISTS hizmat_turi,
  DROP COLUMN IF EXISTS factura,
  DROP COLUMN IF EXISTS extra_service_prices;

ALTER TABLE public.tooth_records DROP COLUMN IF EXISTS doctor;

NOTIFY pgrst, 'reload schema';
