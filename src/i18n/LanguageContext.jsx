import { createContext, useContext, useState, useEffect, useCallback, useMemo, startTransition } from 'react';
import uz from './translations/uz.json';
import ru from './translations/ru.json';
import en from './translations/en.json';
import { lookupTranslation } from './lookup';
import { applyPwaLocale } from '@/lib/pwaLocale';

const translations = { uz, ru, en };

const LanguageContext = createContext(null);

export const LanguageProvider = ({ children }) => {
  const [language, setLanguage] = useState(() => {
    return localStorage.getItem('app_language') || 'uz';
  });

  // t() function depends on language so components always get correct translations
  const t = useCallback((key, params, fallback) => {
    const dict = translations[language] || translations.uz;
    return lookupTranslation(dict, key, params, fallback);
  }, [language]);

  // startTransition = til o'zgarishi LOW-PRIORITY deb belgilanadi
  // React UI ni bloklamay, fon rejimida re-render qiladi → FREEZE YO'Q
  const changeLanguage = useCallback((lang) => {
    if (!translations[lang]) return;
    localStorage.setItem('app_language', lang);
    document.documentElement.lang = lang;
    startTransition(() => {
      setLanguage(lang);
    });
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
