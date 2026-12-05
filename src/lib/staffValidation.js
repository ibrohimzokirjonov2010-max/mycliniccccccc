/** Field errors for a new staff member. Empty object means the form can be saved. */
export function staffFieldErrors(form, { requirePassword = true } = {}) {
  const errors = {};
  if (!String(form?.full_name || '').trim()) errors.full_name = 'Ismni kiriting';
  if (!String(form?.username || '').trim()) errors.username = 'Loginni kiriting';
  const password = String(form?.password || '');
  if (requirePassword && !password) errors.password = 'Parolni kiriting';
  else if (password && password.length < 8) errors.password = 'Parol kamida 8 ta belgidan iborat bo‘lishi kerak';
  if (form?.phone && /[a-z]/i.test(String(form.phone))) errors.phone = 'Telefon faqat raqamlardan iborat bo‘lishi kerak';
  if (form?.commission !== '' && form?.commission != null) {
    const rate = Number(form.commission);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) errors.commission = 'Ulush 0 dan 100 gacha bo‘lishi kerak';
  }
  return errors;
}

export function branchPhoneError(phone) {
  if (!phone) return '';
  if (/[a-z]/i.test(String(phone))) return 'Filial telefoni faqat raqamlardan iborat bo‘lishi kerak';
  return '';
}
