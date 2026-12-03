/** Pure helpers for login navigation and session claims. No secrets are logged. */

const BLOCKED_PREFIX = [/^\/login(?:\/|$)/, /^\/register(?:\/|$)/];

export function safeInternalPath(value) {
  if (typeof value !== 'string') return '';
  const raw = value.trim();
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\') || raw.includes('://')) return '';
  const hashAt = raw.indexOf('#');
  const path = hashAt === -1 ? raw : raw.slice(0, hashAt);
  if (!path || path.length > 300) return '';
  const pathname = path.split('?')[0];
  if (pathname === '/' || BLOCKED_PREFIX.some((re) => re.test(pathname))) return '';
  return path;
}

export function pathAfterLogin(pathname, search, role) {
  const here = safeInternalPath(`${pathname || ''}${search || ''}`);
  if (here) return here;
  return role === 'doctor' ? '/doctor/dashboard' : '/admin/dashboard';
}

export function claimsFromAccessToken(token) {
  const part = String(token || '').split('.')[1];
  if (!part) return null;
  try {
    const padded = part.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (part.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    const meta = payload?.app_metadata || {};
    const id = String(meta.crm_user_id || '').trim();
    if (!id) return null;
    return {
      id,
      role: String(meta.crm_role || 'staff'),
      clinic_id: String(meta.clinic_id || ''),
    };
  } catch {
    return null;
  }
}

export function profileFromSession(session, cached) {
  const claims = claimsFromAccessToken(session?.access_token);
  const cache = cached && typeof cached === 'object' ? cached : null;
  const id = claims?.id || (cache?.id ? String(cache.id) : '');
  if (!id) return null;
  const same = cache && String(cache.id) === id ? cache : null;
  return {
    ...(same || {}),
    id,
    role: claims?.role || same?.role || 'staff',
    clinic_id: claims?.clinic_id || same?.clinic_id || '',
    username: same?.username || '',
    name: same?.name || same?.full_name || '',
  };
}
