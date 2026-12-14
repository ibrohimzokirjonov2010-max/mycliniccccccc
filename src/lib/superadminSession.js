import crypto from 'node:crypto';

/** Super-admin HMAC lifetime. The Supabase session packed inside must not outlive this. */
export const ADMIN_TTL_SEC = 12 * 60 * 60;
const MIN_SECRET_LENGTH = 16;

export function legacySessionSecret(username, password) {
  return crypto.createHash('sha256').update(`superadmin:${username}:${password}`).digest('hex');
}

/**
 * Prefer SUPERADMIN_SESSION_SECRET. Until the CEO sets it, keep the previous derived key
 * and warn once so a deploy does not lock the panel out.
 */
export function resolveSessionSecret(envValue, creds, warn = () => {}) {
  const configured = String(envValue || '').trim();
  if (configured.length >= MIN_SECRET_LENGTH) return { key: configured, source: 'env' };
  warn('SUPERADMIN_SESSION_SECRET is not set. Sessions keep the legacy derived key until the CEO sets this variable.');
  return { key: legacySessionSecret(creds?.username, creds?.password), source: 'legacy' };
}

function mac(secret, body) {
  return crypto.createHmac('sha256', secret).update(body).digest('base64url');
}

function pack(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${mac(secret, body)}`;
}

function unpack(token, secret, now, { allowExpired = false, confirm = false } = {}) {
  const raw = String(token || '').replace(/^Bearer\s+/i, '');
  const match = /^([\w-]+)\.([\w-]+)$/.exec(raw);
  if (!match) return null;
  const expected = mac(secret, match[1]);
  const left = Buffer.from(match[2]);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
  try {
    const payload = JSON.parse(Buffer.from(match[1], 'base64url').toString('utf8'));
    if (payload.role !== 'superadmin' || !payload.sub || !payload.exp) return null;
    const isConfirm = payload.typ === 'confirm';
    if (confirm ? !isConfirm : isConfirm) return null;
    if (!allowExpired && payload.exp < Math.floor(now / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function signAdminToken(secret, { username, now = Date.now(), session = null, exp = null }) {
  const expires = exp || (Math.floor(now / 1000) + ADMIN_TTL_SEC);
  const payload = { sub: username, role: 'superadmin', exp: expires };
  if (session?.access_token && session?.refresh_token) {
    const sessionExp = Number(session.expires_at) || expires;
    payload.sb = {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: Math.min(sessionExp, expires),
    };
  }
  return { token: pack(payload, secret), exp: expires };
}

export function verifyAdminToken(token, secret, now = Date.now(), options = {}) {
  return unpack(token, secret, now, options);
}

export function signConfirmToken(secret, { username, purpose, now = Date.now(), ttlSec = 5 * 60 }) {
  const exp = Math.floor(now / 1000) + ttlSec;
  const payload = { sub: username, role: 'superadmin', typ: 'confirm', purpose, exp };
  return { token: pack(payload, secret), exp };
}

export function verifyConfirmToken(token, secret, purpose, now = Date.now()) {
  const payload = unpack(token, secret, now, { confirm: true });
  if (!payload || payload.purpose !== purpose) return null;
  return payload;
}
