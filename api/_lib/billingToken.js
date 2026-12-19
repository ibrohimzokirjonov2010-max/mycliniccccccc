import crypto from 'node:crypto';

export const BILLING_TOKEN_PREFIX = 'bp_';
export const BILLING_TOKEN_TTL_SEC = 2 * 60 * 60;
export const BILLING_PURPOSE = 'trial_paywall';

function secret() {
  const card = String(process.env.CARD_BINDING_SECRET || '').trim();
  if (card) return card;
  const service = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (service) return service;
  return '';
}

function b64(value) {
  return Buffer.from(value).toString('base64url');
}

export function isBillingToken(token) {
  return String(token || '').startsWith(BILLING_TOKEN_PREFIX);
}

export function signBillingToken({ clinicId, userId, role }, now = Date.now()) {
  const key = secret();
  if (!key) throw new Error('billing_secret_missing');
  const payload = {
    clinic_id: String(clinicId || ''),
    user_id: String(userId || ''),
    role: role == null ? '' : String(role),
    purpose: BILLING_PURPOSE,
    iat: Math.floor(now / 1000),
    exp: Math.floor(now / 1000) + BILLING_TOKEN_TTL_SEC,
  };
  const data = b64(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', key).update(data).digest('base64url');
  return `${BILLING_TOKEN_PREFIX}${data}.${sig}`;
}

export function verifyBillingToken(token, now = Date.now()) {
  const raw = String(token || '');
  if (!raw.startsWith(BILLING_TOKEN_PREFIX)) return null;
  const [data, sig] = raw.slice(BILLING_TOKEN_PREFIX.length).split('.');
  if (!data || !sig) return null;
  const key = secret();
  if (!key) return null;
  const expected = crypto.createHmac('sha256', key).update(data).digest('base64url');
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (payload?.purpose !== BILLING_PURPOSE) return null;
    if (!payload.clinic_id || !payload.user_id || !payload.exp) return null;
    if (payload.exp < Math.floor(now / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function billingActorFromToken(token, now = Date.now()) {
  const payload = verifyBillingToken(token, now);
  if (!payload) return null;
  const role = String(payload.role || '').toLowerCase();
  if (role !== 'admin' && role !== 'owner') return null;
  return {
    kind: 'billing',
    id: String(payload.user_id),
    userId: String(payload.user_id),
    clinicId: String(payload.clinic_id),
    role,
    admin: true,
    phone: '',
    purpose: BILLING_PURPOSE,
  };
}
