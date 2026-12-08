-- SIGNUP_V3 foundation: signup sessions, legal consents, and DB rate limits.
-- Do not apply this to production (zvyggjldzkxwufpnaatr) and do not run `supabase db push`.
-- Migration history is out of sync. Apply only after the repair in
-- supabase/MIGRATION_HISTORY_REPAIR.md and a separate CEO approval.
-- Rollback: supabase/rollbacks/20261208100000_signup_v3_sessions_limits_rollback.sql

CREATE TABLE IF NOT EXISTS public.signup_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  role text NOT NULL,
  clinic_name text NOT NULL,
  owner_name text NOT NULL,
  username text NOT NULL,
  phone text,
  city text,
  password_hash text NOT NULL,
  plan text NOT NULL DEFAULT 'pro',
  terms_version text,
  consent_at timestamptz,
  auto_charge_consent_at timestamptz,
  external_sub text,
  ip text,
  user_agent text,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT signup_sessions_role_chk CHECK (role IN ('owner', 'doctor'))
);

CREATE INDEX IF NOT EXISTS signup_sessions_expires_idx
  ON public.signup_sessions (expires_at);

ALTER TABLE public.signup_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.signup_sessions FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.signup_sessions TO service_role;

CREATE TABLE IF NOT EXISTS public.legal_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  clinic_id text NOT NULL,
  terms_version text NOT NULL,
  consent_at timestamptz NOT NULL,
  auto_charge_consent_at timestamptz,
  ip text,
  user_agent text,
  source text NOT NULL DEFAULT 'register',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT legal_consents_source_chk CHECK (source IN ('register', 'google'))
);

CREATE INDEX IF NOT EXISTS legal_consents_clinic_idx
  ON public.legal_consents (clinic_id, created_at DESC);
CREATE INDEX IF NOT EXISTS legal_consents_user_idx
  ON public.legal_consents (user_id);

ALTER TABLE public.legal_consents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.legal_consents FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.legal_consents TO service_role;

CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  bucket text NOT NULL,
  subject text NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bucket, subject, window_start)
);

CREATE TABLE IF NOT EXISTS public.api_rate_gaps (
  bucket text NOT NULL,
  subject text NOT NULL,
  last_at timestamptz NOT NULL,
  PRIMARY KEY (bucket, subject)
);

ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_rate_gaps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.api_rate_limits FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.api_rate_gaps FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.api_rate_limits TO service_role;
GRANT ALL ON TABLE public.api_rate_gaps TO service_role;

CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_bucket text,
  p_subject text,
  p_limit integer,
  p_window_seconds integer,
  p_min_gap_seconds integer
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_window timestamptz;
  v_last timestamptz;
  v_hits integer;
BEGIN
  IF p_subject IS NULL OR length(p_subject) = 0 OR length(p_subject) > 200 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'bad_subject');
  END IF;
  IF p_limit IS NULL OR p_limit < 1 OR p_window_seconds IS NULL OR p_window_seconds < 1 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'bad_limit');
  END IF;

  IF coalesce(p_min_gap_seconds, 0) > 0 THEN
    INSERT INTO public.api_rate_gaps (bucket, subject, last_at)
    VALUES (p_bucket, p_subject, '-infinity')
    ON CONFLICT (bucket, subject) DO NOTHING;

    SELECT last_at INTO v_last
    FROM public.api_rate_gaps
    WHERE bucket = p_bucket AND subject = p_subject
    FOR UPDATE;

    IF v_last > v_now - make_interval(secs => p_min_gap_seconds) THEN
      RETURN jsonb_build_object(
        'ok', false,
        'reason', 'gap',
        'retry_after', ceil(extract(epoch FROM (v_last + make_interval(secs => p_min_gap_seconds) - v_now)))
      );
    END IF;
  END IF;

  v_window := to_timestamp(floor(extract(epoch FROM v_now) / p_window_seconds) * p_window_seconds);
  INSERT INTO public.api_rate_limits (bucket, subject, window_start, hits)
  VALUES (p_bucket, p_subject, v_window, 1)
  ON CONFLICT (bucket, subject, window_start)
  DO UPDATE SET hits = public.api_rate_limits.hits + 1, updated_at = v_now
  RETURNING hits INTO v_hits;

  IF v_hits > p_limit THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'limit', 'hits', v_hits);
  END IF;

  IF coalesce(p_min_gap_seconds, 0) > 0 THEN
    UPDATE public.api_rate_gaps
    SET last_at = v_now
    WHERE bucket = p_bucket AND subject = p_subject;
  END IF;

  RETURN jsonb_build_object('ok', true, 'hits', v_hits);
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit(text, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, text, integer, integer, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.consume_signup_session(p_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.signup_sessions%ROWTYPE;
BEGIN
  UPDATE public.signup_sessions
  SET consumed_at = clock_timestamp()
  WHERE token_hash = p_token_hash
    AND consumed_at IS NULL
    AND expires_at > clock_timestamp()
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RETURN jsonb_build_object('ok', false);
  END IF;
  RETURN jsonb_build_object('ok', true, 'session', to_jsonb(v_row));
END;
$$;

REVOKE ALL ON FUNCTION public.consume_signup_session(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_signup_session(text) TO service_role;

CREATE OR REPLACE FUNCTION public.clinic_norm_ids(p_prefix text)
RETURNS SETOF text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id
  FROM public.clinics
  WHERE lower(replace(id, '-', '_')) LIKE (
    replace(replace(replace(coalesce(p_prefix, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  ) ESCAPE '\'
  LIMIT 200
$$;

REVOKE ALL ON FUNCTION public.clinic_norm_ids(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clinic_norm_ids(text) TO service_role;

NOTIFY pgrst, 'reload schema';
