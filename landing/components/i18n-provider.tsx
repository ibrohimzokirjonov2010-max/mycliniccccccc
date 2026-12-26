"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { landingError, landingT, readLandingLang, writeLandingLang, type LandingLang } from "@/lib/i18n";

const LandingI18nContext = createContext<{
  language: LandingLang;
  setLanguage: (lang: LandingLang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  te: (code: string | undefined, fallback: string) => string;
} | null>(null);

function initialLandingLang(fallback: LandingLang): LandingLang {
  if (typeof document === "undefined") return fallback;
  const fromHtml = document.documentElement.lang;
  if (fromHtml === "ru" || fromHtml === "en" || fromHtml === "uz") return fromHtml;
  return readLandingLang();
}

export function LandingI18nProvider({
  children,
  initialLang = "uz",
}: {
  children: ReactNode;
  initialLang?: LandingLang;
}) {
  const [language, setLanguageState] = useState<LandingLang>(() => initialLandingLang(initialLang));

  useEffect(() => {
    const saved = readLandingLang();
    setLanguageState(saved);
    document.documentElement.lang = saved;
    writeLandingLang(saved);
  }, []);

  const value = useMemo(() => ({
    language,
    setLanguage: (lang: LandingLang) => {
      const next = writeLandingLang(lang);
      setLanguageState(next);
      document.documentElement.lang = next;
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
