/**
 * Uzbekistan phone mask.
 * A 9-digit local number is kept even when it starts with 998
 * (99 800 00 00). Country code is stripped only when extra digits are present.
 */

export function uzLocalDigits(value) {
  const raw = String(value ?? '');
  let digits = raw.replace(/\D/g, '');
  const hasCountry = raw.includes('+') || digits.length > 9;
  if (digits.startsWith('998') && hasCountry) digits = digits.slice(3);
  else if (digits.length > 9 && digits.startsWith('8')) digits = digits.replace(/^8+/, '');
  return digits.slice(0, 9);
}

export function formatUzPhoneInput(value) {
  const digits = uzLocalDigits(value);
  if (!digits) return '+998 ';
  const op = digits.slice(0, 2);
  const p1 = digits.slice(2, 5);
  const p2 = digits.slice(5, 7);
  const p3 = digits.slice(7, 9);
  return ['+998', op, p1, p2, p3].filter(Boolean).join(' ');
}

export function phonesMatch(a, b) {
  const left = uzLocalDigits(a);
  const right = uzLocalDigits(b);
  return left.length === 9 && left === right;
}

export function findDuplicatePatient(patients, phone, { clinicId, exceptId } = {}) {
  const target = uzLocalDigits(phone);
  if (target.length !== 9) return null;
  return (patients || []).find((row) => {
    if (!row) return false;
    if (exceptId && String(row.id) === String(exceptId)) return false;
    if (clinicId && row.clinic_id && String(row.clinic_id) !== String(clinicId)) return false;
    return phonesMatch(row.phone, target) || phonesMatch(row.phone_secondary, target);
  }) || null;
}
