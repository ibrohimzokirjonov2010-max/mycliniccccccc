-- Undoes 20261203000000_qa_review_hardening.sql.
-- Does not revoke fdi_ok. 20261202190000 grants the same EXECUTE, and removing
-- it here would bring back 42501 on appointment and plan writes while that
-- migration stays applied. The 20261202190000 rollback drops the function.
-- Does not restore the old reject_closed_day body: that body used the session
-- time zone. Re-applying 20261202191000 puts the Tashkent body back.

DROP TRIGGER IF EXISTS qa_users_privilege_guard ON public.users;
DROP FUNCTION IF EXISTS crm_private.users_privilege_guard();
