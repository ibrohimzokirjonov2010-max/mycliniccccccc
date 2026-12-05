-- Rollback for 20261205130000_clinic_and_appointment_grants.sql
-- Removes the grants added there. Rows stay.

revoke select (id, name, logo, expires_at, status, created_at, monthly_fee, last_payment_date, plan)
  on public.clinics from authenticated;

revoke select, insert, update, delete on public.appointments from authenticated;
