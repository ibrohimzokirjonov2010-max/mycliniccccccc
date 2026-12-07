-- Implant factura, extra-service prices (formik and the rest), and the
-- Uzbek service label are columns the form already sends. They were stripped
-- before insert, so the registry price and the FORMIKLAR total drifted.
-- tooth_records.doctor is the name the chart reads. narxi stays out of the
-- table: the client writes that number into price.
-- Nullable. Existing rows are not updated or deleted. anon is not granted.
-- Rollback: supabase/rollbacks/20261207100200_implant_and_tooth_doctor_rollback.sql

ALTER TABLE public.implants
  ADD COLUMN IF NOT EXISTS extra_service_prices jsonb,
  ADD COLUMN IF NOT EXISTS factura jsonb,
  ADD COLUMN IF NOT EXISTS hizmat_turi text;

COMMENT ON COLUMN public.implants.extra_service_prices IS
  'Map of extra service id to unit price. Formik is healing_abutment.';
COMMENT ON COLUMN public.implants.factura IS
  'Saved factura snapshot. The implant unit price stays in price, not in grandTotal.';
COMMENT ON COLUMN public.implants.hizmat_turi IS
  'Service label. Same value as service_name.';

ALTER TABLE public.tooth_records
  ADD COLUMN IF NOT EXISTS doctor text;

COMMENT ON COLUMN public.tooth_records.doctor IS
  'Clinician name shown on the tooth chart.';

GRANT SELECT (extra_service_prices, factura, hizmat_turi),
      INSERT (extra_service_prices, factura, hizmat_turi),
      UPDATE (extra_service_prices, factura, hizmat_turi)
  ON public.implants TO authenticated;

GRANT SELECT (doctor), INSERT (doctor), UPDATE (doctor)
  ON public.tooth_records TO authenticated;

NOTIFY pgrst, 'reload schema';
