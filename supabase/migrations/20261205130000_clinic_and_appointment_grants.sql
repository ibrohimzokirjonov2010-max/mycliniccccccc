-- Restore clinic reads for the signed-in role and keep appointment access.
-- Does not grant clinics.password. Does not update or delete rows.
-- Rollback: supabase/rollbacks/20261205130000_clinic_and_appointment_grants_rollback.sql
-- Apply after 20261205120000_branch_scope_and_list_indexes.sql.

grant select (id, name, logo, expires_at, status, created_at, monthly_fee, last_payment_date, plan)
  on public.clinics to authenticated;

grant select, insert, update, delete on public.appointments to authenticated;
