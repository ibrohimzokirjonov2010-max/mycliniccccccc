import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import uz from './translations/uz.json';
import ru from './translations/ru.json';
import en from './translations/en.json';
import { lookupTranslation } from './lookup';
import { LANGUAGE_STORAGE_KEY, readStoredLanguage, writeStoredLanguage } from './languageStorage';
import { applyPwaLocale } from '@/lib/pwaLocale';

const translations = { uz, ru, en };

const LanguageContext = createContext(null);

export const LanguageProvider = ({ children }) => {
  // localStorage.app_language is the only language source. Header, Settings, and reload all read it.
  const [language, setLanguage] = useState(() => readStoredLanguage());

  // t() function depends on language so components always get correct translations
  const t = useCallback((key, params, fallback) => {
    const dict = translations[language] || translations.uz;
    return lookupTranslation(dict, key, params, fallback);
  }, [language]);

  const changeLanguage = useCallback((lang) => {
    if (!translations[lang]) return;
    const next = writeStoredLanguage(lang);
    document.documentElement.lang = next;
    setLanguage(next);
  }, []);

  useEffect(() => {
    const sync = () => setLanguage(readStoredLanguage());
    const onStorage = (event) => {
      if (!event.key || event.key === LANGUAGE_STORAGE_KEY) sync();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    applyPwaLocale(language);
  }, [language]);

  const availableLanguages = useMemo(() => [
    { code: 'uz', name: "O'zbek",  nativeName: "O'zbek",  flag: '🇺🇿' }, // i18n-allow: language autonym
    { code: 'ru', name: 'Russian', nativeName: 'Русский', flag: '🇷🇺' },
    { code: 'en', name: 'English', nativeName: 'English', flag: '🇬🇧' },
  ], []);

  const value = useMemo(() => ({
    language,
    changeLanguage,
    t,
    availableLanguages,
  }), [language, changeLanguage, t, availableLanguages]);

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useTranslation = () => {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useTranslation must be used within a LanguageProvider');
  return ctx;
};

export default LanguageContext;
