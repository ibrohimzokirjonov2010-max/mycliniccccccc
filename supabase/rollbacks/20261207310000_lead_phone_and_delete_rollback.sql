-- Undo lead phone checks and the delete-only manager policy.
-- Does not rewrite or delete lead rows.

DROP TRIGGER IF EXISTS crm_reject_invalid_lead_phone ON public.leads;
DROP POLICY IF EXISTS crm_leads_delete_manager ON public.leads;
DROP FUNCTION IF EXISTS crm_private.reject_invalid_lead_phone();

NOTIFY pgrst, 'reload schema';
