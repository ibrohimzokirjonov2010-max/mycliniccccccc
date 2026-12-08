import { leadPhoneError } from './leadPhone.js';

export const LOGIN_PLACEHOLDER = 'masalan: dr_aziz';
export const LOGIN_TAKEN_MESSAGE = 'Bu login band';

const LOGIN_RE = /^[a-z0-9][a-z0-9._-]{2,59}$/i;

export function registerFieldErrors(form = {}, { requireDigit = false } = {}) {
  const errors = {};
  if (!String(form.clinicName || '').trim()) errors.clinicName = 'Klinika nomini kiriting';
  const username = String(form.username || '').trim();
  if (!username) errors.username = 'Loginni kiriting';
  else if (!LOGIN_RE.test(username)) errors.username = 'Login kamida 3 ta belgi: lotin, raqam, . _ -';
  const password = String(form.password || '');
  if (!password) errors.password = 'Parolni kiriting';
  else if (password.length < 8 || (requireDigit && !/\d/.test(password))) errors.password = requireDigit && password.length >= 8
    ? 'Parolda kamida 1 ta raqam bo‘lsin'
    : 'Parol kamida 8 ta belgidan iborat bo‘lsin';
  const phone = leadPhoneError(form.phone);
  if (phone) errors.phone = phone;
  return errors;
}

/** API answers only available/band. Never a user id or clinic. */
export function loginAvailabilityMessage(available) {
  return available ? '' : LOGIN_TAKEN_MESSAGE;
}
