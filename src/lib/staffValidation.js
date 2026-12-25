import { translate } from '../i18n/translate.js';

/** Field errors for a new staff member. Empty object means the form can be saved. */
export function staffFieldErrors(form, { requirePassword = true } = {}) {
  const errors = {};
  if (!String(form?.full_name || '').trim()) errors.full_name = translate('settings.staff.errorEnterName');
  if (!String(form?.username || '').trim()) errors.username = translate('staff.usernameRequired');
  const password = String(form?.password || '');
  if (requirePassword && !password) errors.password = translate('login.enterPassword');
  else if (password && password.length < 8) errors.password = translate('settings.staff.errorMinPassword');
  if (form?.phone && /[a-z]/i.test(String(form.phone))) errors.phone = translate('staff.phoneDigitsOnly');
  if (form?.commission !== '' && form?.commission != null) {
    const rate = Number(form.commission);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) errors.commission = translate('staff.commissionRange');
  }
  return errors;
}

export function branchPhoneError(phone) {
  const raw = String(phone || '').trim();
  if (!raw) return '';
  const compact = raw.replace(/[\s()-]/g, '');
  const digits = raw.replace(/\D/g, '');
  const normalized = /^\+998\d{9}$/.test(compact)
    ? compact
    : (digits.length === 9
      ? `+998${digits}`
      : (digits.length === 12 && digits.startsWith('998') ? `+${digits}` : compact));
  if (!/^\+998\d{9}$/.test(normalized)) return translate('settings.branches.phoneInvalid');
  return '';
}
