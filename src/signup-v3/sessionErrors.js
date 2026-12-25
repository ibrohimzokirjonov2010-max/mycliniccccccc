import { translate } from '../i18n/translate.js';

function networkMessage() {
  return translate('remaining.signup.network');
}

/** Every code api/auth.js or signupSession.js can return for signup-session. */
export const SIGNUP_SESSION_ERRORS = {
  bad_username: {
    get message() { return translate('remaining.signup.usernameReserved'); },
    field: 'username',
  },
  weak_password: {
    get message() { return translate('remaining.signup.weakPassword'); },
    field: 'password',
  },
  phone_format: {
    get message() { return translate('remaining.signup.phoneFormatDot'); },
    field: 'phone',
  },
  phone_taken: {
    get message() { return translate('remaining.signup.phoneTaken'); },
    field: 'phone',
  },
  consent_required: {
    get message() { return translate('remaining.signup.consentNeeded'); },
    field: 'consent',
  },
  invalid_payload: {
    get message() { return translate('remaining.signup.invalidPayload'); },
    field: 'clinicName',
  },
  too_many_requests: {
    get message() { return translate('remaining.signup.tooMany10'); },
    field: '',
  },
  forbidden_origin: {
    get message() { return translate('remaining.signup.officialOrigin'); },
    field: '',
  },
  method_not_allowed: { get message() { return networkMessage(); }, field: '' },
  bad_request: { get message() { return translate('remaining.signup.signupClosed'); }, field: '' },
  db_error: { get message() { return networkMessage(); }, field: '' },
  server_error: { get message() { return networkMessage(); }, field: '' },
  server_not_configured: { get message() { return networkMessage(); }, field: '' },
  unavailable: { get message() { return networkMessage(); }, field: '' },
  session_unavailable: { get message() { return networkMessage(); }, field: '' },
  invalid_token: { get message() { return translate('remaining.signup.googleExpired'); }, field: '' },
  name_required: { get message() { return translate('remaining.signup.enterFullName'); }, field: 'name' },
  signup_expired: { get message() { return translate('remaining.signup.sessionExpiredRestart'); }, field: '' },
  clinic_taken: { get message() { return translate('remaining.signup.clinicNameTaken'); }, field: 'clinicName' },
  username_taken: { get message() { return translate('staff.usernameTaken'); }, field: 'username' },
  google_taken: { get message() { return translate('remaining.signup.googleTaken'); }, field: '' },
};

export function signupSessionFailure({ status = 0, data = null } = {}) {
  if (status === 200 && (data?.signup_token || data?.session)) return null;
  if (!status || status >= 500) {
    return { message: networkMessage(), field: '', screen: 'owner' };
  }
  const known = SIGNUP_SESSION_ERRORS[data?.error];
  if (known) return { message: known.message, field: known.field, screen: 'owner' };
  return { message: translate('remaining.signup.signupStartFailed'), field: '', screen: 'owner' };
}

/** Field errors stay on the field. The banner is only for errors with no field. */
export function sessionErrorPresentation(failure) {
  if (!failure) return { banner: '', errors: {} };
  if (failure.field) return { banner: '', errors: { [failure.field]: failure.message } };
  return { banner: failure.message, errors: {} };
}

export function sessionStillValid(token, expiresAt, now = Date.now()) {
  return Boolean(token) && Number(expiresAt) > now + 5000;
}
