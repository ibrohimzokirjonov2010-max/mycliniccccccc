-- Rollback for 20261203190000_patient_consents_and_branches.sql
-- Drops only the tables added by that migration.

drop policy if exists clinic_branches_delete on public.clinic_branches;
drop policy if exists clinic_branches_update on public.clinic_branches;
drop policy if exists clinic_branches_insert on public.clinic_branches;
drop policy if exists clinic_branches_select on public.clinic_branches;
drop table if exists public.clinic_branches;

drop policy if exists patient_consents_delete on public.patient_consents;
drop policy if exists patient_consents_update on public.patient_consents;
drop policy if exists patient_consents_insert on public.patient_consents;
drop policy if exists patient_consents_select on public.patient_consents;
drop table if exists public.patient_consents;
