import { translate } from './appTranslate.js';

/** Pure helpers for the mobile audit so node tests can cover them. */

export function wizardCloseNeedsConfirm({ saved = false, step = 1, fullName = '', phone = '', address = '' } = {}) {
  if (saved) return false;
  return step > 1 || Boolean(String(fullName || '').trim()) || Boolean(String(phone || '').trim()) || Boolean(String(address || '').trim());
}

export function patientStepFieldErrors({ lastName = '', firstName = '', phoneDigits = '', gender = '', doctorId = '' } = {}) {
  const errors = {};
  if (!String(lastName || '').trim()) errors.last_name = translate('patients.wizard.errorLastNameRequired');
  if (!String(firstName || '').trim()) errors.first_name = translate('login.googleNameError');
  if (String(phoneDigits || '').replace(/\D/g, '').length < 9) errors.phone = translate('remaining.lib.phoneIncomplete');
  if (!String(gender || '').trim()) errors.gender = translate('remaining.lib.genderRequired');
  if (!String(doctorId || '').trim()) errors.doctor = translate('payments.doctorPlaceholder');
  return errors;
}

export function firstPatientField(errors = {}) {
  return ['last_name', 'first_name', 'phone', 'gender', 'doctor'].find((key) => errors[key]) || '';
}

export const CLINIC_SECRET_KEYS = ['api_key', 'license_key', 'payme_merchant_id', 'click_service_id', 'click_merchant_id', 'card_token'];

export function stripClinicSecrets(extra) {
  const next = { ...(extra || {}) };
  CLINIC_SECRET_KEYS.forEach((key) => { delete next[key]; });
  return next;
}

export function canRevealClinicKey(role) {
  const value = String(role || '').toLowerCase();
  return value === 'owner' || value === 'admin';
}

export const MASKED_SECRET = '••••••••••••';

export function onboardingStorageKey() {
  return 'has_completed_onboarding';
}
