import crypto from 'node:crypto';

/** RFC 6238 TOTP (HMAC-SHA1, 30s, 6 digits). Secret is base32. No secret is stored in the repo. */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Decode(input) {
  const clean = String(input || '').toUpperCase().replace(/=+$/g, '').replace(/\s+/g, '');
  if (!clean) return null;
  let bits = '';
  for (const ch of clean) {
    const val = ALPHABET.indexOf(ch);
    if (val < 0) return null;
    bits += val.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function hotp(secret, counter, digits = 6) {
  const key = Buffer.isBuffer(secret) ? secret : base32Decode(secret);
  if (!key?.length) return '';
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = digest[digest.length - 1] & 0xf;
  const bin = ((digest[offset] & 0x7f) << 24)
    | (digest[offset + 1] << 16)
    | (digest[offset + 2] << 8)
    | digest[offset + 3];
  return String(bin % (10 ** digits)).padStart(digits, '0');
}

export function totp(secret, now = Date.now(), { step = 30, digits = 6 } = {}) {
  const counter = Math.floor(Math.floor(now / 1000) / step);
  return hotp(secret, counter, digits);
}

function sameCode(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

/** Accepts the current step and one step either side, so a few seconds of clock skew still works. */
export function verifyTotp(secret, code, now = Date.now(), { window = 1, step = 30, digits = 6 } = {}) {
  const normalized = String(code || '').replace(/\s+/g, '');
  if (!new RegExp(`^\\d{${digits}}$`).test(normalized)) return false;
  const counter = Math.floor(Math.floor(now / 1000) / step);
  for (let drift = -window; drift <= window; drift += 1) {
    const expected = hotp(secret, counter + drift, digits);
    if (expected && sameCode(expected, normalized)) return true;
  }
  return false;
}
