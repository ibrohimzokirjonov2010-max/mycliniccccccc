-- Patient consent archive and premium clinic branches.
-- Reversible: supabase/rollbacks/20261203190200_patient_consents_and_branches_rollback.sql
-- Apply after 20261118120400_phase1_plan_rls.sql (crm_private.jwt_clinic_id, current_plan, is_clinic_admin).
-- Does not update or delete existing rows.

create table if not exists public.patient_consents (
  id bigint generated always as identity primary key,
  clinic_id text not null,
  patient_id text not null,
  client_id text,
  template_id text not null default 'general',
  template_title text not null default '',
  body text not null default '',
  note text not null default '',
  signed_on date,
  patient_signature text not null default '',
  doctor_signature text not null default '',
  doctor_name text not null default '',
  created_at timestamptz not null default now(),
  constraint patient_consents_clinic_len check (char_length(btrim(clinic_id)) between 1 and 80),
  constraint patient_consents_patient_len check (char_length(btrim(patient_id)) between 1 and 80),
  constraint patient_consents_template_len check (char_length(template_id) between 1 and 40)
);

create unique index if not exists patient_consents_client_uidx
  on public.patient_consents (clinic_id, client_id)
  where client_id is not null;

create index if not exists patient_consents_clinic_patient_idx
  on public.patient_consents (clinic_id, patient_id, created_at desc);

alter table public.patient_consents enable row level security;
alter table public.patient_consents force row level security;

revoke all on table public.patient_consents from public, anon;
grant select, insert, update, delete on table public.patient_consents to authenticated;
grant all on table public.patient_consents to service_role;
grant usage, select on sequence public.patient_consents_id_seq to authenticated, service_role;

drop policy if exists patient_consents_select on public.patient_consents;
create policy patient_consents_select on public.patient_consents
  for select to authenticated
  using (clinic_id = (select crm_private.jwt_clinic_id()));

drop policy if exists patient_consents_insert on public.patient_consents;
create policy patient_consents_insert on public.patient_consents
  for insert to authenticated
  with check (clinic_id = (select crm_private.jwt_clinic_id()));

drop policy if exists patient_consents_update on public.patient_consents;
create policy patient_consents_update on public.patient_consents
  for update to authenticated
  using (clinic_id = (select crm_private.jwt_clinic_id()))
  with check (clinic_id = (select crm_private.jwt_clinic_id()));

drop policy if exists patient_consents_delete on public.patient_consents;
create policy patient_consents_delete on public.patient_consents
  for delete to authenticated
  using (
    clinic_id = (select crm_private.jwt_clinic_id())
    and (select crm_private.is_clinic_admin())
  );

create table if not exists public.clinic_branches (
  id bigint generated always as identity primary key,
  clinic_id text not null,
  name text not null,
  address text not null default '',
  phone text not null default '',
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  constraint clinic_branches_name_len check (char_length(btrim(name)) between 1 and 120),
  constraint clinic_branches_clinic_len check (char_length(btrim(clinic_id)) between 1 and 80)
);

create unique index if not exists clinic_branches_one_primary
  on public.clinic_branches (clinic_id)
  where is_primary;

create index if not exists clinic_branches_clinic_idx
  on public.clinic_branches (clinic_id, name);

alter table public.clinic_branches enable row level security;
alter table public.clinic_branches force row level security;

revoke all on table public.clinic_branches from public, anon;
grant select, insert, update, delete on table public.clinic_branches to authenticated;
grant all on table public.clinic_branches to service_role;
grant usage, select on sequence public.clinic_branches_id_seq to authenticated, service_role;

drop policy if exists clinic_branches_select on public.clinic_branches;
create policy clinic_branches_select on public.clinic_branches
  for select to authenticated
  using (clinic_id = (select crm_private.jwt_clinic_id()));

drop policy if exists clinic_branches_insert on public.clinic_branches;
create policy clinic_branches_insert on public.clinic_branches
  for insert to authenticated
  with check (
    clinic_id = (select crm_private.jwt_clinic_id())
    and (select crm_private.current_plan()) = 'premium'
    and (select crm_private.is_clinic_admin())
  );

drop policy if exists clinic_branches_update on public.clinic_branches;
create policy clinic_branches_update on public.clinic_branches
  for update to authenticated
  using (
    clinic_id = (select crm_private.jwt_clinic_id())
    and (select crm_private.current_plan()) = 'premium'
    and (select crm_private.is_clinic_admin())
  )
  with check (
    clinic_id = (select crm_private.jwt_clinic_id())
    and (select crm_private.current_plan()) = 'premium'
    and (select crm_private.is_clinic_admin())
  );

drop policy if exists clinic_branches_delete on public.clinic_branches;
create policy clinic_branches_delete on public.clinic_branches
  for delete to authenticated
  using (
    clinic_id = (select crm_private.jwt_clinic_id())
    and (select crm_private.current_plan()) = 'premium'
    and (select crm_private.is_clinic_admin())
  );
