/** Permanent 11–48. Primary 51–85. */
export function fdiKind(fdi) {
  const n = Number(String(fdi || '').replace(/\D/g, ''));
  if (n >= 11 && n <= 48) return 'permanent';
  if (n >= 51 && n <= 85) return 'primary';
  return '';
}

export function serviceToothKind(name) {
  const text = String(name || '').toLowerCase();
  if (/sut\s*tish|sut tish|primary tooth|milk tooth/.test(text)) return 'primary';
  if (/doimiy\s*tish|permanent tooth/.test(text)) return 'permanent';
  return '';
}

/** Empty string when the service and the tooth agree, or either side is unspecified. */
export function toothServiceMismatch(serviceName, fdi) {
  const want = serviceToothKind(serviceName);
  const have = fdiKind(fdi);
  if (!want || !have || want === have) return '';
  const label = String(serviceName || '').trim();
  if (want === 'primary') return `${fdi} doimiy tish. «${label}» sut tishi uchun.`;
  return `${fdi} sut tishi. «${label}» doimiy tish uchun.`;
}
