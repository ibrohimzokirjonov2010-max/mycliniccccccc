import { canonicalPhone, phoneKey } from './phoneNumber.js';

/** +998 and 9 subscriber digits. Empty is invalid for a new or edited lead phone. */
export function leadPhoneError(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return 'Telefon raqamini kiriting';
  if (/[a-z]/i.test(raw)) return 'Telefon faqat raqamlardan iborat bo‘lsin';
  const key = phoneKey(raw);
  if (!(key.length === 12 && key.startsWith('998'))) return 'Telefon +998 va 9 ta raqam bo‘lishi kerak';
  return '';
}

export function maskLeadPhone(value) {
  let digits = String(value ?? '').replace(/\D/g, '');
  if (digits.startsWith('998')) digits = digits.slice(3);
  digits = digits.slice(0, 9);
  if (!digits) return '+998 ';
  const parts = ['+998', digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 7), digits.slice(7, 9)];
  return parts.filter(Boolean).join(' ');
}

export function normalizeLeadPhone(value) {
  if (leadPhoneError(value)) return '';
  return canonicalPhone(value);
}
