-- Drops SIGNUP_V3 session, consent, and rate-limit objects. Stored hashes and consent rows are lost.
DROP FUNCTION IF EXISTS public.clinic_norm_ids(text);
DROP FUNCTION IF EXISTS public.consume_signup_session(text);
DROP FUNCTION IF EXISTS public.consume_rate_limit(text, text, integer, integer, integer);
DROP TABLE IF EXISTS public.api_rate_gaps;
DROP TABLE IF EXISTS public.api_rate_limits;
DROP TABLE IF EXISTS public.legal_consents;
DROP TABLE IF EXISTS public.signup_sessions;
NOTIFY pgrst, 'reload schema';
