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

/**
 * Owner and doctor deep links are opened as /admin/patient-<id> or
 * /doctor/patients/<id>. The card lives at /patients/<id>.
 */
export function canonicalAppPath(value) {
  const path = safeInternalPath(value);
  if (!path) return '';
  const q = path.indexOf('?');
  const pathname = q === -1 ? path : path.slice(0, q);
  const search = q === -1 ? '' : path.slice(q);
  const match = pathname.match(/^\/(?:admin|doctor)\/(?:patients\/)?(patient-[A-Za-z0-9_-]+)\/?$/);
  if (!match) return path;
  return `/patients/${match[1]}${search}`;
}

export function pathAfterLogin(pathname, search, role) {
  const params = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  const requested = canonicalAppPath(safeInternalPath(params.get('next') || ''));
  if (requested) return requested;
  const here = canonicalAppPath(safeInternalPath(`${pathname || ''}${search || ''}`));
  if (here) return here;
  return role === 'doctor' ? '/doctor/dashboard' : '/admin/dashboard';
}

/** Login URL that comes back to this page after a successful sign-in. */
export function loginPathFor(pathname, search) {
  const next = canonicalAppPath(safeInternalPath(`${pathname || ''}${search || ''}`));
  if (!next) return '/login';
  return `/login?next=${encodeURIComponent(next)}`;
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

function parseStoredSession(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.access_token) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * The clinic session lives in localStorage unless «Meni eslab qolsin» is off.
 * iOS drops sessionStorage when it discards the tab or Home Screen PWA, and
 * the other store can still hold an older access token with no
 * app_metadata.clinic_id. RLS then matches no clinic row. Prefer the copy
 * whose token still carries the clinic claim.
 */
export function pickStoredSession(primaryRaw, secondaryRaw) {
  const primary = parseStoredSession(primaryRaw);
  const secondary = parseStoredSession(secondaryRaw);
  if (primary && !secondary) return primaryRaw;
  if (secondary && !primary) return secondaryRaw;
  if (!primary && !secondary) return null;
  const primaryClinic = clinicIdFromAccessToken(primary.access_token);
  const secondaryClinic = clinicIdFromAccessToken(secondary.access_token);
  if (primaryClinic && !secondaryClinic) return primaryRaw;
  if (secondaryClinic && !primaryClinic) return secondaryRaw;
  const primaryExp = Number(primary.expires_at) || 0;
  const secondaryExp = Number(secondary.expires_at) || 0;
  return secondaryExp > primaryExp ? secondaryRaw : primaryRaw;
}

/** Clinic id baked into the access token. Empty when RLS jwt_clinic_id() would be null. */
export function clinicIdFromAccessToken(token) {
  return String(claimsFromAccessToken(token)?.clinic_id || '').trim();
}

/**
 * login — there is no access token, so the app must open the login screen.
 * reissue — a token exists but has no clinic claim, so clinics SELECT returns no row.
 * read — query clinics.id with this claim. Do not use a different id from localStorage.
 */
/**
 * Only a rejected credential ends the session. A 403, a 500, a missing column,
 * or a network failure must leave the owner signed in.
 */
export function shouldAbandonSession({ status, code, message } = {}) {
  const text = String(message || '').toLowerCase();
  const marker = String(code || status || '');
  if (status === 401 || marker === '401' || marker === 'PGRST301') return true;
  return /jwt expired|invalid jwt|invalid claim/.test(text);
}

export function clinicSessionAction(session) {
  if (!session?.access_token) return { action: 'login' };
  const claims = claimsFromAccessToken(session.access_token);
  if (claims?.role === 'superadmin') return { action: 'read', clinicId: String(claims.clinic_id || '').trim() };
  const clinicId = String(claims?.clinic_id || '').trim();
  if (clinicId) return { action: 'read', clinicId };
  return { action: 'reissue' };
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
