import uz from './translations/uz.json' with { type: 'json' };
import ru from './translations/ru.json' with { type: 'json' };
import en from './translations/en.json' with { type: 'json' };
import { lookupTranslation } from './lookup.js';

const dictionaries = { uz, ru, en };

export function currentLanguage() {
  try {
    const saved = localStorage.getItem('app_language');
    if (saved === 'ru' || saved === 'en' || saved === 'uz') return saved;
  } catch {
    // Storage can be unavailable in non-browser callers.
  }
  return 'uz';
}

export function translate(key, params, language = currentLanguage()) {
  const dict = dictionaries[language] || dictionaries.uz;
  return lookupTranslation(dict, key, params);
}
