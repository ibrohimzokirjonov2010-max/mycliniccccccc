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

export function mintCredentialStepUp(actor, env = process.env, now = Date.now()) {
  if (!actor?.userId || !actor?.clinicId || !signingKey(env)) return null;
  const exp = now + STEP_UP_MS;
  const payload = `${actor.userId}.${actor.clinicId}.${exp}`;
  const sig = hmac(payload, env);
  if (!sig) return null;
  return { token: `${payload}.${sig}`, expires_at: exp };
}

export function verifyCredentialStepUp(token, actor, env = process.env, now = Date.now()) {
  const raw = String(token || '');
  const parts = raw.split('.');
  if (parts.length !== 4) return false;
  const [userId, clinicId, expRaw, sig] = parts;
  const exp = Number(expRaw);
  if (!userId || !clinicId || !Number.isFinite(exp) || exp <= now) return false;
  if (String(actor?.userId) !== userId || String(actor?.clinicId) !== clinicId) return false;
  const payload = `${userId}.${clinicId}.${expRaw}`;
  const expected = hmac(payload, env);
  if (!expected || !sig) return false;
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
