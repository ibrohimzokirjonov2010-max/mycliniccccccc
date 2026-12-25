import { canonicalPhone } from './phoneNumber.js';
import { formatUzPhoneInput, readLeadPhoneChange } from './phoneInput.js';
import { translate } from './appTranslate.js';

export { readLeadPhoneChange };

/**
 * Lead phones: +998 (9 local digits) is the default. Any other E.164
 * number is 8–15 digits and does not start with 0. Letters and short
 * values ('abc', '12') are invalid. The database trigger uses the same rule
 * for every source.
 */
export function leadPhoneDigits(value) {
  return String(value ?? '').replace(/\D/g, '');
}

export function canonicalLeadPhone(value) {
  const raw = String(value ?? '').trim();
  if (!raw || /[a-z]/i.test(raw)) return '';
  let digits = leadPhoneDigits(raw);
  if (digits.length === 9) digits = `998${digits}`;
  if (digits.length === 12 && digits.startsWith('998')) return canonicalPhone(digits);
  if (digits.length >= 8 && digits.length <= 15 && /^[1-9][0-9]+$/.test(digits)) return `+${digits}`;
  return '';
}

/** Empty is invalid for a new or edited lead phone. */
export function leadPhoneError(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return translate('remaining.lib.phoneRequired');
  if (/[a-z]/i.test(raw)) return translate('remaining.lib.phoneDigitsOnly');
  if (!canonicalLeadPhone(raw)) return translate('remaining.lib.phoneFormat');
  return '';
}

export function maskLeadPhone(value) {
  const trimmed = String(value ?? '').trim();
  const digits = leadPhoneDigits(trimmed);
  if (!trimmed) return '';
  if (trimmed === '+') return '+';
  // A leading + that is not Uzbekistan stays international, including a partial +90.
  if (trimmed.startsWith('+') && digits && !digits.startsWith('998') && !(digits.length <= 3 && '998'.startsWith(digits))) {
    return `+${digits.slice(0, 15)}`;
  }
  return formatUzPhoneInput(trimmed);
}

export function normalizeLeadPhone(value) {
  return canonicalLeadPhone(value);
}
