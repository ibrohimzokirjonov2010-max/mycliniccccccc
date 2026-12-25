-- Rollback for 20261225100000_user_password_vault.sql
-- Drops the encrypted password copies. Login hashes are not touched.

DROP FUNCTION IF EXISTS public.log_credential_reveal(text, text, text, text);
DROP FUNCTION IF EXISTS public.delete_user_password_vault(text);
DROP FUNCTION IF EXISTS public.list_clinic_password_vault(text);
DROP FUNCTION IF EXISTS public.get_user_password_vault(text);
DROP FUNCTION IF EXISTS public.set_user_password_vault(text, text, text);

DROP TABLE IF EXISTS crm_private.credential_reveal_log;
DROP TABLE IF EXISTS crm_private.user_password_vault;

NOTIFY pgrst, 'reload schema';
