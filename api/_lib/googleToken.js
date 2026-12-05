import crypto from 'node:crypto';

const ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const seen = new Map();

function decodeJson(part) {
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
}

function remember(signature) {
  const now = Date.now();
  for (const [key, at] of seen) {
    if (now - at > 10 * 60 * 1000) seen.delete(key);
  }
  if (seen.has(signature)) return false;
  seen.set(signature, now);
  return true;
}

async function defaultJwks() {
  const response = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  if (!response.ok) throw new Error('jwks_unavailable');
  return response.json();
}

/**
 * Verify a Google Identity Services ID token.
 * aud must be our client id, iss must be Google, exp must be in the future,
 * email_verified must be true, and nonce must match the button that started the flow.
 */
export async function verifyGoogleIdToken(credential, {
  clientId,
  nonce,
  now = Date.now(),
  fetchJwks = defaultJwks,
  maxAgeMs = 10 * 60 * 1000,
} = {}) {
  const parts = String(credential || '').split('.');
  if (parts.length !== 3) throw new Error('invalid_token');
  const header = decodeJson(parts[0]);
  const payload = decodeJson(parts[1]);
  if (header.alg !== 'RS256' || !header.kid) throw new Error('invalid_token');
  const jwks = await fetchJwks();
  const jwk = (jwks.keys || []).find((key) => key.kid === header.kid);
  if (!jwk) throw new Error('invalid_token');
  const key = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const valid = crypto.createVerify('RSA-SHA256')
    .update(`${parts[0]}.${parts[1]}`)
    .verify(key, Buffer.from(parts[2], 'base64url'));
  if (!valid) throw new Error('invalid_token');
  if (!remember(parts[2])) throw new Error('replayed_token');
  const aud = payload.aud;
  const audienceOk = aud === clientId || (Array.isArray(aud) && aud.includes(clientId));
  if (!clientId || !audienceOk) throw new Error('invalid_token');
  if (!ISSUERS.has(payload.iss)) throw new Error('invalid_token');
  if (!payload.exp || payload.exp * 1000 <= now) throw new Error('invalid_token');
  if (payload.iat && now - payload.iat * 1000 > maxAgeMs) throw new Error('invalid_token');
  if (payload.email_verified !== true && payload.email_verified !== 'true') throw new Error('email_unverified');
  if (!payload.sub || !payload.email) throw new Error('invalid_token');
  if (!nonce || payload.nonce !== nonce) throw new Error('bad_nonce');
  return {
    sub: String(payload.sub),
    email: String(payload.email).toLowerCase(),
    name: String(payload.name || payload.given_name || '').slice(0, 120),
    emailVerified: true,
  };
}
