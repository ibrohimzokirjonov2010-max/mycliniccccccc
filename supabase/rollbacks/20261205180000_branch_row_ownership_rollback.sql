-- Rollback for 20261205180000_branch_row_ownership.sql
-- Drops the same-clinic trigger and the branch_id columns added for
-- implants, inventory, recalls, technicians, and technician jobs.
-- Does not drop branch_id from patients, appointments, payments, expenses,
-- treatment plans, debts, or leads. Does not delete business rows.

DO $drop_trigger$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'patients', 'appointments', 'payments', 'expenses', 'treatment_plans', 'debts', 'leads',
    'implants', 'inventory', 'recalls', 'technicians', 'technician_jobs'
  ]
  LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      CONTINUE;
    END IF;
    EXECUTE format('DROP TRIGGER IF EXISTS crm_branch_same_clinic ON public.%I', t);
  END LOOP;
END
$drop_trigger$;

DROP FUNCTION IF EXISTS crm_private.reject_mismatched_branch();

DROP INDEX IF EXISTS public.idx_implants_clinic_branch;
DROP INDEX IF EXISTS public.idx_inventory_clinic_branch;
DROP INDEX IF EXISTS public.idx_recalls_clinic_branch;
DROP INDEX IF EXISTS public.idx_technicians_clinic_branch;
DROP INDEX IF EXISTS public.idx_technician_jobs_clinic_branch;

ALTER TABLE IF EXISTS public.implants DROP COLUMN IF EXISTS branch_id;
ALTER TABLE IF EXISTS public.inventory DROP COLUMN IF EXISTS branch_id;
ALTER TABLE IF EXISTS public.recalls DROP COLUMN IF EXISTS branch_id;
ALTER TABLE IF EXISTS public.technicians DROP COLUMN IF EXISTS branch_id;
ALTER TABLE IF EXISTS public.technician_jobs DROP COLUMN IF EXISTS branch_id;
