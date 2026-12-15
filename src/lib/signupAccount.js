import { googlePhoneError } from './googleSignup.js';
import { passwordError as policyPasswordError } from './passwordPolicy.js';

/** Shared with api/_lib/signupSession.js. Do not keep a second copy. */
export const RESERVED_USERNAMES = Object.freeze(['admin', 'root', 'administrator']);
const RESERVED = new Set(RESERVED_USERNAMES);
export const SIGNUP_USERNAME_RE = /^[a-z0-9][a-z0-9._]{2,29}$/;

export function signupUsernameProblem(value) {
  const text = String(value || '').trim().toLowerCase();
  if (!SIGNUP_USERNAME_RE.test(text)) return 'format';
  if (RESERVED.has(text)) return 'reserved';
  return '';
}

export function signupPasswordRejected(password) {
  return policyPasswordError(password, { requireDigit: true });
}

export function signupPhoneRejected(phone) {
  return googlePhoneError(phone);
}
