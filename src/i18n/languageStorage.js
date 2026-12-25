/** Single source of truth for the UI language. */
export const LANGUAGE_STORAGE_KEY = 'app_language';

export function normalizeLanguage(value) {
  return value === 'ru' || value === 'en' || value === 'uz' ? value : 'uz';
}

export function readStoredLanguage() {
  try {
    return normalizeLanguage(localStorage.getItem(LANGUAGE_STORAGE_KEY));
  } catch {
    return 'uz';
  }
}

export function writeStoredLanguage(language) {
  const next = normalizeLanguage(language);
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
  } catch {
    // Storage can be unavailable; the in-memory language still updates.
  }
  return next;
}
