import bcrypt from 'bcryptjs';

const BCRYPT_RE = /^\$2[aby]\$\d{2}\$/;

export function isBcryptHash(stored) {
  return BCRYPT_RE.test(String(stored || ''));
}

/** Rejects empty and non-bcrypt values. There is no plaintext comparison. */
export async function checkPassword(plain, stored) {
  if (!plain || !stored || !isBcryptHash(stored)) return false;
  try {
    return await bcrypt.compare(String(plain), String(stored));
  } catch {
    return false;
  }
}
