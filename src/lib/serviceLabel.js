/** Display-only. Stored service names stay as written. */
export function displayServiceName(name) {
  const text = String(name || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.charAt(0).toLocaleUpperCase('uz-Latn') + text.slice(1);
}
