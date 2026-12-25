import { leadPhoneError } from './leadPhone.js';
import { translate } from '../i18n/translate.js';

export function loginPlaceholder() {
  return translate('remaining.register.loginPlaceholder');
}

export const LOGIN_PLACEHOLDER = {
  toString() { return loginPlaceholder(); },
  valueOf() { return loginPlaceholder(); },
  includes(part) { return loginPlaceholder().includes(part); },
};

export function loginTakenMessage() {
  return translate('staff.usernameTaken');
}

export const LOGIN_TAKEN_MESSAGE = {
  toString() { return loginTakenMessage(); },
  valueOf() { return loginTakenMessage(); },
};

const LOGIN_RE = /^[a-z0-9][a-z0-9._-]{2,59}$/i;

export function registerFieldErrors(form = {}, { requireDigit = false } = {}) {
  const errors = {};
  if (!String(form.clinicName || '').trim()) errors.clinicName = translate('remaining.register.enterClinicName');
  const username = String(form.username || '').trim();
  if (!username) errors.username = translate('remaining.register.enterLogin');
  else if (!LOGIN_RE.test(username)) errors.username = translate('remaining.register.loginMin3');
  const password = String(form.password || '');
  if (!password) errors.password = translate('remaining.register.enterPassword');
  else if (password.length < 8 || (requireDigit && !/\d/.test(password))) errors.password = requireDigit && password.length >= 8
    ? translate('remaining.register.passwordNeedDigitShort')
    : translate('remaining.register.passwordMin8Short');
  const phone = leadPhoneError(form.phone);
  if (phone) errors.phone = phone;
  return errors;
}

/** API answers only available/band. Never a user id or clinic. */
export function loginAvailabilityMessage(available) {
  return available ? '' : loginTakenMessage();
}
