-- Branch id on the lists an admin filters, plus the missing clinic+date indexes.
-- Nullable branch_id. Existing rows stay NULL and keep showing on the primary branch.
-- No row updates and no deletes.
-- Rollback: supabase/rollbacks/20261205120000_branch_scope_and_list_indexes_rollback.sql
-- Apply after 20261205110000_staff_field_checks.sql.

alter table public.patients add column if not exists branch_id bigint;
alter table public.appointments add column if not exists branch_id bigint;
alter table public.payments add column if not exists branch_id bigint;
alter table public.expenses add column if not exists branch_id bigint;
alter table public.treatment_plans add column if not exists branch_id bigint;
alter table public.debts add column if not exists branch_id bigint;
alter table public.leads add column if not exists branch_id bigint;

create index if not exists idx_patients_clinic_branch on public.patients (clinic_id, branch_id);
create index if not exists idx_appointments_clinic_branch on public.appointments (clinic_id, branch_id);
create index if not exists idx_payments_clinic_branch on public.payments (clinic_id, branch_id);
create index if not exists idx_expenses_clinic_branch on public.expenses (clinic_id, branch_id);
create index if not exists idx_treatment_plans_clinic_branch on public.treatment_plans (clinic_id, branch_id);
create index if not exists idx_debts_clinic_branch on public.debts (clinic_id, branch_id);
create index if not exists idx_leads_clinic_branch on public.leads (clinic_id, branch_id);

create index if not exists idx_patients_clinic_created on public.patients (clinic_id, created_date desc);
create index if not exists idx_expenses_clinic_date on public.expenses (clinic_id, date desc);
create index if not exists idx_treatment_plans_clinic_created on public.treatment_plans (clinic_id, created_date desc);
create index if not exists idx_leads_clinic_created on public.leads (clinic_id, created_date desc);
create index if not exists idx_debts_clinic_created on public.debts (clinic_id, created_date desc);

grant select (branch_id), insert (branch_id), update (branch_id) on public.patients to authenticated;
grant select (branch_id), insert (branch_id), update (branch_id) on public.appointments to authenticated;
grant select (branch_id), insert (branch_id), update (branch_id) on public.payments to authenticated;
grant select (branch_id), insert (branch_id), update (branch_id) on public.expenses to authenticated;
grant select (branch_id), insert (branch_id), update (branch_id) on public.treatment_plans to authenticated;
grant select (branch_id), insert (branch_id), update (branch_id) on public.debts to authenticated;
grant select (branch_id), insert (branch_id), update (branch_id) on public.leads to authenticated;
