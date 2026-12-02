/** FDI tooth numbers. Permanent 11-18, 21-28, 31-38, 41-48. Primary 51-55, 61-65, 71-75, 81-85. */

const PERMANENT = new Set();
const PRIMARY = new Set();
for (const quad of [1, 2, 3, 4]) {
  for (let pos = 1; pos <= 8; pos += 1) PERMANENT.add(quad * 10 + pos);
}
for (const quad of [5, 6, 7, 8]) {
  for (let pos = 1; pos <= 5; pos += 1) PRIMARY.add(quad * 10 + pos);
}

export function isFdiTooth(value) {
  const n = Number(String(value ?? '').trim());
  if (!Number.isInteger(n)) return false;
  return PERMANENT.has(n) || PRIMARY.has(n);
}

/** Split a field that may hold one tooth or a comma-separated list. Empty is allowed. */
export function invalidFdiTokens(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return [];
  return raw
    .split(/[^0-9]+/)
    .filter(Boolean)
    .filter((token) => !isFdiTooth(token));
}

export function assertFdiField(value) {
  const bad = invalidFdiTokens(value);
  if (bad.length) {
    const error = new Error(`Tish raqami FDI bo'yicha emas: ${bad.join(', ')}`);
    error.code = 'bad_tooth';
    throw error;
  }
  return true;
}
