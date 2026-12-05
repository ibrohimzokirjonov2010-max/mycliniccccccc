-- Rollback for 20261205120000_branch_scope_and_list_indexes.sql
-- Drops the branch column and the indexes added by that migration.
-- Patient, payment, and other business rows are not deleted.

drop index if exists public.idx_patients_clinic_branch;
drop index if exists public.idx_appointments_clinic_branch;
drop index if exists public.idx_payments_clinic_branch;
drop index if exists public.idx_expenses_clinic_branch;
drop index if exists public.idx_treatment_plans_clinic_branch;
drop index if exists public.idx_debts_clinic_branch;
drop index if exists public.idx_leads_clinic_branch;
drop index if exists public.idx_patients_clinic_created;
drop index if exists public.idx_expenses_clinic_date;
drop index if exists public.idx_treatment_plans_clinic_created;
drop index if exists public.idx_leads_clinic_created;
drop index if exists public.idx_debts_clinic_created;

alter table public.patients drop column if exists branch_id;
alter table public.appointments drop column if exists branch_id;
alter table public.payments drop column if exists branch_id;
alter table public.expenses drop column if exists branch_id;
alter table public.treatment_plans drop column if exists branch_id;
alter table public.debts drop column if exists branch_id;
alter table public.leads drop column if exists branch_id;
