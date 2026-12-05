import crypto from 'node:crypto';

export function signGoogleProof(secret, claims, now = Date.now()) {
  const body = {
    sub: String(claims.sub || ''),
    email: String(claims.email || '').toLowerCase(),
    name: String(claims.name || '').slice(0, 120),
    exp: now + 10 * 60 * 1000,
  };
  const payload = Buffer.from(JSON.stringify(body)).toString('base64url');
  const sig = crypto.createHmac('sha256', String(secret)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function readGoogleProof(secret, token, now = Date.now()) {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', String(secret)).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let body;
  try { body = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); } catch { return null; }
  if (!body?.sub || !body?.email || !body?.exp || body.exp < now) return null;
  return body;
}
