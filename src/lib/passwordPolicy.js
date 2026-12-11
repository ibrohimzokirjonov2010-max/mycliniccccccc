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
