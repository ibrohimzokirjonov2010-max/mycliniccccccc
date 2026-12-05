-- Rollback for 20261205140000_google_identities.sql
-- Drops the Google link table and its functions. User and password rows stay.

drop function if exists public.crm_google_identity_lookup(text);
drop function if exists public.crm_google_identity_link(text, text, text);
drop function if exists public.crm_google_identity_unlink(text);
drop table if exists crm_private.google_identities;
