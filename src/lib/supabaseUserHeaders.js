/**
 * REST headers for a signed-in clinic user.
 * The anon key may be the apikey header. It must not be the bearer token:
 * anon has no grant on appointments, and that request is 401 / 42501.
 * No session means no request.
 */
export function supabaseUserHeaders(anonKey, accessToken) {
  const key = String(anonKey || '').trim();
  const token = String(accessToken || '').trim();
  if (!key || !token || token === key) return null;
  return {
    apikey: key,
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };
}
