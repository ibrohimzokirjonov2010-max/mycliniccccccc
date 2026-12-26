-- Restrict public.users SELECT.
-- Platform admin keeps every row.
-- A clinic admin/owner keeps every row in their clinic.
-- Any other signed-in clinic role may read only their own row.
-- Staff-page grants do not widen SELECT. Those users list colleagues through
-- /api/auth?action=clinic-staff and write colleagues through save-staff.
-- INSERT/UPDATE/DELETE policies are unchanged.
-- The #154 schedule trigger reads users through SECURITY DEFINER helpers,
-- so it does not depend on the caller's SELECT visibility.
-- staff-credentials stays on the service role.
--
-- Do not apply this from the agent. QA applies it after review.
-- Rollback: supabase/rollbacks/20261226120000_users_select_self_or_admin_rollback.sql

DROP POLICY IF EXISTS crm_users_select ON public.users;
CREATE POLICY crm_users_select ON public.users FOR SELECT TO authenticated
  USING (
    crm_private.is_platform_admin()
    OR (
      clinic_id = crm_private.jwt_clinic_id()
      AND (
        crm_private.is_clinic_admin()
        OR id = crm_private.jwt_user_id()
      )
    )
  );
