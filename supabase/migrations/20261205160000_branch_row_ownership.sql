-- Give implants, inventory, recalls, technicians, and technician jobs their own branch.
-- Nullable branch_id. Existing rows stay NULL and keep showing on the primary branch.
-- A non-null branch_id must be a clinic_branches row of the same clinic. This is a
-- trigger, not a foreign key, so rows already stored are not checked or rewritten.
-- Users, x-rays, and tooth records stay clinic-wide.
-- Does not update or delete existing rows.
-- Rollback: supabase/rollbacks/20261205160000_branch_row_ownership_rollback.sql
-- Apply after 20261205150000_branch_create_rules.sql.

DO $add_branch_columns$
BEGIN
  IF to_regclass('public.implants') IS NOT NULL THEN
    EXECUTE 'alter table public.implants add column if not exists branch_id bigint';
    EXECUTE 'create index if not exists idx_implants_clinic_branch on public.implants (clinic_id, branch_id)';
    EXECUTE 'grant select (branch_id), insert (branch_id), update (branch_id) on public.implants to authenticated';
  END IF;
  IF to_regclass('public.inventory') IS NOT NULL THEN
    EXECUTE 'alter table public.inventory add column if not exists branch_id bigint';
    EXECUTE 'create index if not exists idx_inventory_clinic_branch on public.inventory (clinic_id, branch_id)';
    EXECUTE 'grant select (branch_id), insert (branch_id), update (branch_id) on public.inventory to authenticated';
  END IF;
  IF to_regclass('public.recalls') IS NOT NULL THEN
    EXECUTE 'alter table public.recalls add column if not exists branch_id bigint';
    EXECUTE 'create index if not exists idx_recalls_clinic_branch on public.recalls (clinic_id, branch_id)';
    EXECUTE 'grant select (branch_id), insert (branch_id), update (branch_id) on public.recalls to authenticated';
  END IF;
  IF to_regclass('public.technicians') IS NOT NULL THEN
    EXECUTE 'alter table public.technicians add column if not exists branch_id bigint';
    EXECUTE 'create index if not exists idx_technicians_clinic_branch on public.technicians (clinic_id, branch_id)';
    EXECUTE 'grant select (branch_id), insert (branch_id), update (branch_id) on public.technicians to authenticated';
  END IF;
  IF to_regclass('public.technician_jobs') IS NOT NULL THEN
    EXECUTE 'alter table public.technician_jobs add column if not exists branch_id bigint';
    EXECUTE 'create index if not exists idx_technician_jobs_clinic_branch on public.technician_jobs (clinic_id, branch_id)';
    EXECUTE 'grant select (branch_id), insert (branch_id), update (branch_id) on public.technician_jobs to authenticated';
  END IF;
END
$add_branch_columns$;

CREATE OR REPLACE FUNCTION crm_private.reject_mismatched_branch()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = crm_private, public
AS $fn$
BEGIN
  IF NEW.branch_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.clinic_id IS NULL OR btrim(NEW.clinic_id) = '' THEN
    RAISE EXCEPTION 'branch_id requires clinic_id' USING ERRCODE = '23502';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.clinic_branches AS b
    WHERE b.id = NEW.branch_id
      AND b.clinic_id = NEW.clinic_id
  ) THEN
    RAISE EXCEPTION 'branch_id does not belong to this clinic' USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END
$fn$;

-- The inserting role must be able to run the trigger function. It is invoker,
-- so clinic_branches row security still applies, and the function is not in an exposed schema.
REVOKE ALL ON FUNCTION crm_private.reject_mismatched_branch() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION crm_private.reject_mismatched_branch() TO authenticated;

DO $branch_owner_trigger$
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
    IF NOT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = t
        AND column_name = 'branch_id'
    ) THEN
      CONTINUE;
    END IF;
    EXECUTE format('DROP TRIGGER IF EXISTS crm_branch_same_clinic ON public.%I', t);
    EXECUTE format(
      'CREATE TRIGGER crm_branch_same_clinic
         BEFORE INSERT OR UPDATE OF branch_id, clinic_id ON public.%I
         FOR EACH ROW EXECUTE FUNCTION crm_private.reject_mismatched_branch()',
      t
    );
  END LOOP;
END
$branch_owner_trigger$;
