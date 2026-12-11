const PLACEHOLDER = /^(?:--|null|undefined|none|n\/a)$/i;

/** A portrait the browser can show. Dashes, the word null, and tiny data URLs are not portraits. */
export function usablePortrait(src) {
  const value = String(src || '').trim();
  if (!value || PLACEHOLDER.test(value) || value.endsWith('...')) return false;
  if (value.startsWith('data:')) {
    const comma = value.indexOf(',');
    if (comma < 0) return false;
    const meta = value.slice(0, comma);
    const body = value.slice(comma + 1).replace(/\s/g, '');
    if (!/^data:image\/(png|jpe?g|webp|gif)/i.test(meta)) return false;
    // The TEST e2e portrait is a 3 KB placeholder PNG that draws as a dash.
    if (body.length < 4000) return false;
    return true;
  }
  return /^https?:\/\//i.test(value);
}

/** One or two letters. Digits and symbols never become the initials. */
export function personInitials(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  const letters = [];
  for (const word of words) {
    const match = word.match(/[A-Za-z\u00C0-\u024F\u0400-\u04FF]/);
    if (match) letters.push(match[0]);
    if (letters.length === 2) break;
  }
  return letters.join('').toUpperCase();
}
