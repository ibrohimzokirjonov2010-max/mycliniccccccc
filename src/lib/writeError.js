/** Turn a PostgREST/Postgres failure into the text the screen should show. */

export function explainWriteError(error) {
  if (error?.explained) return error;
  const code = String(error?.code || '');
  const msg = String(error?.message || error?.details || error || '');
  const blob = `${code} ${msg}`;
  let text = msg || 'Saqlanmadi';
  if (/day_closed/i.test(blob)) text = "Bu kun yopilgan, to'lov qabul qilinmaydi";
  else if (code === '42501' || /42501|permission denied|row-level security/i.test(blob)) text = "Bu amal uchun ruxsat yo'q";
  else if (/price_zero/i.test(blob)) text = "Narx 0 bo'lishi mumkin emas";
  else if (code === '23505' || /23505|duplicate key/i.test(blob)) text = `23505 ${msg}`;
  else if (code === '23514' || /23514/.test(blob)) text = msg || 'Tekshiruv rad etdi';
  const out = new Error(text);
  out.code = code;
  out.explained = true;
  return out;
}

export function isMissingTableError(error) {
  const code = String(error?.code || '');
  return code === '42P01' || code === 'PGRST205';
}
