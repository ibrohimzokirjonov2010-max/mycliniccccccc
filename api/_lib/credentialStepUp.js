import crypto from 'node:crypto';

const STEP_UP_MS = 5 * 60 * 1000;

function signingKey(env = process.env) {
  return String(env.CRM_PASSWORD_VAULT_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
}

function hmac(payload, env) {
  const key = signingKey(env);
  if (!key) return '';
  return crypto.createHmac('sha256', key).update(payload).digest('base64url');
}

function encodePayload(value) {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function decodePayload(raw) {
  try {
    const parsed = JSON.parse(Buffer.from(String(raw || ''), 'base64url').toString('utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function mintCredentialStepUp(actor, env = process.env, now = Date.now()) {
  if (!actor?.userId || !actor?.clinicId || !signingKey(env)) return null;
  const exp = now + STEP_UP_MS;
  const payload = encodePayload({
    u: String(actor.userId),
    c: String(actor.clinicId),
    e: exp,
  });
  const sig = hmac(payload, env);
  if (!sig) return null;
  return { token: `${payload}.${sig}`, expires_at: exp };
}

export function verifyCredentialStepUp(token, actor, env = process.env, now = Date.now()) {
  const raw = String(token || '');
  const dot = raw.lastIndexOf('.');
  if (dot <= 0 || dot === raw.length - 1) return false;
  const payload = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const data = decodePayload(payload);
  const userId = String(data?.u || '');
  const clinicId = String(data?.c || '');
  const exp = Number(data?.e);
  if (!userId || !clinicId || !Number.isFinite(exp) || exp <= now) return false;
  if (String(actor?.userId) !== userId || String(actor?.clinicId) !== clinicId) return false;
  const expected = hmac(payload, env);
  if (!expected || !sig) return false;
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
