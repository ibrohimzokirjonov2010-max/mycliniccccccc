-- Google sign-in identity. Service role only. Password hashes stay in crm_private.user_passwords.
-- A Google account is linked by google_sub, never by guessing an existing email.
-- Rollback: supabase/rollbacks/20261205140000_google_identities_rollback.sql
-- Apply after 20261205130000_clinic_and_appointment_grants.sql.
-- Does not update or delete existing user rows.

create table if not exists crm_private.google_identities (
  google_sub text primary key,
  user_id text not null,
  google_email text not null,
  created_at timestamptz not null default now()
);

create unique index if not exists google_identities_user_uidx
  on crm_private.google_identities (user_id);

revoke all on table crm_private.google_identities from public, anon, authenticated;
grant all on table crm_private.google_identities to service_role;

create or replace function public.crm_google_identity_lookup(p_sub text)
returns text
language sql
stable
security definer
set search_path = crm_private, public
as $$
  select user_id from crm_private.google_identities where google_sub = p_sub
$$;

create or replace function public.crm_google_identity_link(p_sub text, p_user_id text, p_email text)
returns void
language plpgsql
security definer
set search_path = crm_private, public
as $$
begin
  insert into crm_private.google_identities (google_sub, user_id, google_email)
  values (p_sub, p_user_id, p_email);
end
$$;

create or replace function public.crm_google_identity_unlink(p_user_id text)
returns void
language plpgsql
security definer
set search_path = crm_private, public
as $$
begin
  delete from crm_private.google_identities where user_id = p_user_id;
end
$$;

revoke all on function public.crm_google_identity_lookup(text) from public, anon, authenticated;
revoke all on function public.crm_google_identity_link(text, text, text) from public, anon, authenticated;
revoke all on function public.crm_google_identity_unlink(text) from public, anon, authenticated;
grant execute on function public.crm_google_identity_lookup(text) to service_role;
grant execute on function public.crm_google_identity_link(text, text, text) to service_role;
grant execute on function public.crm_google_identity_unlink(text) to service_role;
