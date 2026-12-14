import { createClient } from '@supabase/supabase-js';

function supabaseUrl() {
  return process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
}

/**
 * Return the session minted at login. Refresh the access token when it is near expiry.
 * Never calls magic-link minting.
 */
export async function reusePackedSession(packed, hmacExp, nowSec = Math.floor(Date.now() / 1000)) {
  if (!packed?.refresh_token) return { session: null, rotated: false };
  if (!hmacExp || hmacExp <= nowSec) return { expired: true, session: packed };
  const accessStillGood = packed.access_token && Number(packed.expires_at) > nowSec + 30;
  if (accessStillGood) {
    return {
      rotated: false,
      session: {
        access_token: packed.access_token,
        refresh_token: packed.refresh_token,
        expires_at: Math.min(Number(packed.expires_at), hmacExp),
        token_type: 'bearer',
      },
    };
  }
  const url = supabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { session: null, rotated: false };
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const refreshed = await client.auth.refreshSession({ refresh_token: packed.refresh_token });
  const next = refreshed.data?.session;
  if (refreshed.error || !next?.access_token || !next?.refresh_token) return { session: null, rotated: false };
  return {
    rotated: true,
    session: {
      access_token: next.access_token,
      refresh_token: next.refresh_token,
      expires_at: Math.min(Number(next.expires_at) || hmacExp, hmacExp),
      expires_in: next.expires_in,
      token_type: next.token_type || 'bearer',
    },
  };
}

/** Revoke every Supabase session for the super-admin auth user. Requires that user's access token. */
export async function revokeAccessToken(sb, accessToken) {
  if (!accessToken || !sb?.auth?.admin?.signOut) return false;
  const { error } = await sb.auth.admin.signOut(accessToken, 'global');
  return !error;
}
