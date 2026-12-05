import { canonicalPhone, phoneHasLetters, phoneKey } from './phoneNumber.js';

const RESERVED = new Set(['admin', 'root', 'administrator']);

export function googlePhoneError(phone) {
  if (!String(phone || '').trim()) return 'phone_required';
  if (phoneHasLetters(phone)) return 'phone_letters';
  const key = phoneKey(phone);
  if (key.length !== 12 || !key.startsWith('998')) return 'phone_format';
  return '';
}

export function googleNameError(name) {
  if (String(name || '').trim().length < 2) return 'name_required';
  return '';
}

export function googleClinicIdError(id) {
  const value = String(id || '').trim().toLowerCase();
  if (!/^[a-z0-9]+([_-][a-z0-9]+)*$/.test(value)) return 'clinic_id';
  return '';
}

/** A verified Google account does not take over a password login. Only a stored google_sub does. */
export function googleLoginDecision({ emailVerified, linkedUserId }) {
  if (!emailVerified) return { action: 'reject', error: 'email_unverified' };
  if (linkedUserId) return { action: 'login', userId: linkedUserId };
  return { action: 'complete' };
}

export function usernameFromGoogleEmail(email) {
  const local = String(email || '').split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 24);
  if (local.length >= 3 && !RESERVED.has(local)) return local;
  return '';
}

export function canonicalGooglePhone(phone) {
  return canonicalPhone(phone);
}
