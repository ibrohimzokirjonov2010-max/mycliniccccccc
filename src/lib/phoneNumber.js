export function phoneDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

/** Comparable key: 998 + 9 digits when the number is Uzbek. */
export function phoneKey(value) {
  let digits = phoneDigits(value);
  if (digits.length === 9) digits = `998${digits}`;
  if (digits.startsWith('998')) return digits.slice(0, 12);
  return digits;
}

export function canonicalPhone(value) {
  const digits = phoneKey(value);
  if (digits.length === 12 && digits.startsWith('998')) {
    return `+998 ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10, 12)}`;
  }
  return String(value || '').trim();
}

export function phoneHasLetters(value) {
  return /[a-z]/i.test(String(value || ''));
}

export function findPhoneDuplicates(patients, phone, ignoreId) {
  const key = phoneKey(phone);
  if (key.length < 12) return [];
  return (patients || []).filter((row) => row && String(row.id) !== String(ignoreId || '') && phoneKey(row.phone) === key);
}

export function findNameDuplicates(patients, name, ignoreId) {
  const key = String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (key.length < 3) return [];
  return (patients || []).filter((row) => {
    if (!row || String(row.id) === String(ignoreId || '')) return false;
    const label = String(row.full_name || '').trim().toLowerCase().replace(/\s+/g, ' ');
    return label.length >= 3 && label === key;
  });
}
