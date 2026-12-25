"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { landingError, landingT, readLandingLang, type LandingLang } from "@/lib/i18n";

const LandingI18nContext = createContext<{
  language: LandingLang;
  setLanguage: (lang: LandingLang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  te: (code: string | undefined, fallback: string) => string;
} | null>(null);

export function LandingI18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<LandingLang>("uz");

  useEffect(() => {
    const saved = readLandingLang();
    setLanguageState(saved);
    document.documentElement.lang = saved;
  }, []);

  const value = useMemo(() => ({
    language,
    setLanguage: (lang: LandingLang) => {
      setLanguageState(lang);
      try { localStorage.setItem("app_language", lang); } catch { /* ignore */ }
      document.documentElement.lang = lang;
    },
    t: (key: string, vars?: Record<string, string | number>) => landingT(language, key, vars),
    te: (code: string | undefined, fallback: string) => landingError(language, code, fallback),
  }), [language]);

  return <LandingI18nContext.Provider value={value}>{children}</LandingI18nContext.Provider>;
}

export function useLandingI18n() {
  const ctx = useContext(LandingI18nContext);
  if (!ctx) throw new Error("useLandingI18n must be used within LandingI18nProvider");
  return ctx;
}
