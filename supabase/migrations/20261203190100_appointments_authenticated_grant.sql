-- ============================================================================
-- Appointments: authenticated clinic sessions can use the table again.
--
-- Browser error: 401 permission denied for table appointments.
-- anon is revoked on purpose (phase 1). Other tenant tables still have
-- GRANT for authenticated; appointments was granted to anon only, so the
-- same user JWT that reads patients fails on appointments.
-- RLS stays enabled. anon is not granted. No policy is widened.
-- Apply on the CRM project only. Do not run this on StomaHub.
-- ============================================================================

DO $appointments_grant$
DECLARE
  relkind "char";
BEGIN
  IF to_regclass('public.appointments') IS NULL THEN
    RETURN;
  END IF;

  SELECT c.relkind INTO relkind
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = 'appointments';

  EXECUTE 'REVOKE ALL ON TABLE public.appointments FROM anon';
  EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.appointments TO authenticated';

  IF relkind = 'r' THEN
    EXECUTE 'ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'appointments'
  ) THEN
    IF to_regprocedure('crm_private.can_access(text,text,text)') IS NOT NULL THEN
      EXECUTE $policy$
        CREATE POLICY crm_tenant_access ON public.appointments
          FOR ALL TO authenticated
          USING (crm_private.can_access(clinic_id, 'appointments'))
          WITH CHECK (crm_private.can_access(clinic_id, 'appointments'))
      $policy$;
    ELSE
      EXECUTE $policy$
        CREATE POLICY crm_tenant_access ON public.appointments
          FOR ALL TO authenticated
          USING (
            clinic_id = NULLIF(btrim(auth.jwt() -> 'app_metadata' ->> 'clinic_id'), '')
            OR coalesce(auth.jwt() -> 'app_metadata' ->> 'crm_role', '') = 'superadmin'
          )
          WITH CHECK (
            clinic_id = NULLIF(btrim(auth.jwt() -> 'app_metadata' ->> 'clinic_id'), '')
            OR coalesce(auth.jwt() -> 'app_metadata' ->> 'crm_role', '') = 'superadmin'
          )
      $policy$;
    END IF;
  END IF;
END
$appointments_grant$;

NOTIFY pgrst, 'reload schema';
