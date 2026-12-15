/** New and changed passwords. Existing shorter passwords keep working until they are changed. */
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 72;

/**
 * Default is length only, so current registration stays valid while SIGNUP_V3 is off.
 * SIGNUP_V3 passes { requireDigit: true }: at least one digit, still max 72.
 */
export function passwordError(password, { requireDigit = false } = {}) {
  const value = String(password ?? '');
  if (value.length < MIN_PASSWORD_LENGTH || value.length > MAX_PASSWORD_LENGTH) return 'weak_password';
  if (requireDigit && !/\d/.test(value)) return 'weak_password';
  return '';
}

const PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** Browser and Node both expose getRandomValues. Generated passwords are at least 10 characters and pass the policy. */
export function generateCompliantPassword(length = 12) {
  const size = Math.max(10, Math.min(MAX_PASSWORD_LENGTH, Number(length) || 12));
  const bytes = new Uint8Array(size);
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) throw new Error('crypto_unavailable');
  cryptoApi.getRandomValues(bytes);
  const chars = Array.from(bytes, (byte) => PASSWORD_ALPHABET[byte % PASSWORD_ALPHABET.length]);
  if (!/\d/.test(chars.join(''))) chars[0] = '7';
  const password = chars.join('');
  if (passwordError(password, { requireDigit: true })) throw new Error('weak_password');
  return password;
}
