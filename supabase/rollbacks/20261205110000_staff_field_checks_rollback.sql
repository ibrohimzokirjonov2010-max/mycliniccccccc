-- Rollback for 20261205110000_staff_field_checks.sql
-- Drops the validation triggers only. Rows stay as they are.

DROP TRIGGER IF EXISTS crm_reject_invalid_staff_fields ON public.users;
DROP TRIGGER IF EXISTS crm_reject_invalid_branch_phone ON public.clinic_branches;
DROP FUNCTION IF EXISTS crm_private.reject_invalid_staff_fields();
DROP FUNCTION IF EXISTS crm_private.reject_invalid_branch_phone();
