-- Rollback for 20261205100000_implant_passport_columns.sql
-- Drops only the columns that migration added. Rows stay.
-- Values that were copied out of notes remain in notes. cost is untouched.
-- A price that existed only in the new column is removed with the column.

ALTER TABLE public.implants DROP COLUMN IF EXISTS tooth_data_map;
ALTER TABLE public.implants DROP COLUMN IF EXISTS services_list;
ALTER TABLE public.implants DROP COLUMN IF EXISTS service_custom;
ALTER TABLE public.implants DROP COLUMN IF EXISTS service_name;
ALTER TABLE public.implants DROP COLUMN IF EXISTS needs_fill;
ALTER TABLE public.implants DROP COLUMN IF EXISTS incomplete_data;
ALTER TABLE public.implants DROP COLUMN IF EXISTS price;

NOTIFY pgrst, 'reload schema';
