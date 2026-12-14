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

export const CONFIRM_TTL_SEC = 5 * 60;
/** Longer than the token lifetime, so a use in the next rate-limit window still counts as a reuse. */
export const CONFIRM_REUSE_GAP_SEC = CONFIRM_TTL_SEC + 60;

export function signConfirmToken(secret, { username, purpose, now = Date.now(), ttlSec = CONFIRM_TTL_SEC, jti = '' }) {
  const exp = Math.floor(now / 1000) + ttlSec;
  const id = String(jti || '').trim() || crypto.randomBytes(16).toString('hex');
  const payload = { sub: username, role: 'superadmin', typ: 'confirm', purpose, exp, jti: id };
  return { token: pack(payload, secret), exp, jti: id };
}

/**
 * Arguments for the existing consume_rate_limit function.
 * p_min_gap_seconds is "since last use" and is checked before the window counter,
 * so one jti cannot succeed twice even when floor(now/window) moves.
 */
export function confirmConsumeArgs(jti) {
  const subject = String(jti || '').trim();
  if (!subject || subject.length > 200) return null;
  return {
    bucket: 'superadmin_confirm',
    subject,
    limit: 1,
    windowSeconds: CONFIRM_TTL_SEC,
    minGapSeconds: CONFIRM_REUSE_GAP_SEC,
  };
}

/**
 * In-memory twin of public.consume_rate_limit.
 * The gap row is locked for the whole call, matching FOR UPDATE, so two overlapping calls cannot both pass.
 */
export function createRateLimitStore() {
  return { gaps: new Map(), windows: new Map(), tail: Promise.resolve() };
}

export function applyConsumeRateLimit(store, { bucket, subject, limit, windowSeconds, minGapSeconds = 0 }, nowMs) {
  if (!subject || String(subject).length > 200) return { ok: false, reason: 'bad_subject' };
  if (!limit || limit < 1 || !windowSeconds || windowSeconds < 1) return { ok: false, reason: 'bad_limit' };
  const now = Number(nowMs);
  const gapKey = `${bucket}\0${subject}`;
  if (minGapSeconds > 0) {
    if (!store.gaps.has(gapKey)) store.gaps.set(gapKey, Number.NEGATIVE_INFINITY);
    const last = store.gaps.get(gapKey);
    if (last > now - minGapSeconds * 1000) {
      return { ok: false, reason: 'gap', retry_after: Math.ceil((last + minGapSeconds * 1000 - now) / 1000) };
    }
  }
  const windowStart = Math.floor(now / 1000 / windowSeconds) * windowSeconds * 1000;
  const winKey = `${bucket}\0${subject}\0${windowStart}`;
  const hits = (store.windows.get(winKey) || 0) + 1;
  store.windows.set(winKey, hits);
  if (hits > limit) return { ok: false, reason: 'limit', hits };
  if (minGapSeconds > 0) store.gaps.set(gapKey, now);
  return { ok: true, hits };
}

export function applyConsumeRateLimitAtomic(store, args, nowMs) {
  const run = store.tail.then(() => applyConsumeRateLimit(store, args, nowMs));
  store.tail = run.then(() => undefined, () => undefined);
  return run;
}

export function verifyConfirmToken(token, secret, purpose, now = Date.now()) {
  const payload = unpack(token, secret, now, { confirm: true });
  if (!payload || payload.purpose !== purpose) return null;
  return payload;
}
