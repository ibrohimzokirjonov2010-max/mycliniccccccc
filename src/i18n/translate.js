import uz from './translations/uz.json' with { type: 'json' };
import ru from './translations/ru.json' with { type: 'json' };
import en from './translations/en.json' with { type: 'json' };
import { lookupTranslation } from './lookup.js';
import { readStoredLanguage } from './languageStorage.js';

const dictionaries = { uz, ru, en };

export function currentLanguage() {
  return readStoredLanguage();
}

export function translate(key, params, language = currentLanguage()) {
  const dict = dictionaries[language] || dictionaries.uz;
  return lookupTranslation(dict, key, params);
}
