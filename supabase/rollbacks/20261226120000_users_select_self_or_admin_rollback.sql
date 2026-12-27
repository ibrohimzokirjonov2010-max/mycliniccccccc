-- Restore crm_users_select exactly as created in
-- supabase/migrations/20261118120400_phase1_plan_rls.sql

DROP POLICY IF EXISTS crm_users_select ON public.users;
CREATE POLICY crm_users_select ON public.users FOR SELECT TO authenticated
  USING (clinic_id = crm_private.jwt_clinic_id() OR crm_private.is_platform_admin());
