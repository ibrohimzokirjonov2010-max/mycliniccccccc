/** A portrait the browser can show. Placeholders, dashes, and tiny data URLs are not portraits. */
export function usablePortrait(src) {
  const value = String(src || '').trim();
  if (!value || value === '-' || value === '--' || value.endsWith('...')) return false;
  if (value.startsWith('data:')) {
    const comma = value.indexOf(',');
    if (comma < 0) return false;
    const meta = value.slice(0, comma);
    const body = value.slice(comma + 1).replace(/\s/g, '');
    if (!/^data:image\/(png|jpe?g|webp|gif)/i.test(meta)) return false;
    if (body.length < 64) return false;
    return true;
  }
  return /^https?:\/\//i.test(value);
}
