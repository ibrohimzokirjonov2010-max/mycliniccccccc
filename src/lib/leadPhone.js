import { canonicalPhone } from './phoneNumber.js';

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
  if (!raw) return 'Telefon raqamini kiriting';
  if (/[a-z]/i.test(raw)) return 'Telefon faqat raqamlardan iborat bo‘lsin';
  if (!canonicalLeadPhone(raw)) return 'Telefon +998 (9 ta raqam) yoki xalqaro + va 8–15 raqam bo‘lsin';
  return '';
}

export function maskLeadPhone(value) {
  const trimmed = String(value ?? '').trim();
  const digits = leadPhoneDigits(trimmed);
  if (!trimmed) return '+998 ';
  if (trimmed === '+') return '+';
  // A leading + that is not Uzbekistan stays international, including a partial +90.
  if (trimmed.startsWith('+') && !digits.startsWith('998')) return `+${digits.slice(0, 15)}`;
  let local = digits.startsWith('998') ? digits.slice(3) : digits;
  local = local.slice(0, 9);
  if (!local) return '+998 ';
  const parts = ['+998', local.slice(0, 2), local.slice(2, 5), local.slice(5, 7), local.slice(7, 9)];
  return parts.filter(Boolean).join(' ');
}

export function normalizeLeadPhone(value) {
  return canonicalLeadPhone(value);
}
