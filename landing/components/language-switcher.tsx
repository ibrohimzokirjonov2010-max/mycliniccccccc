"use client";

import { LANDING_LANGS } from "@/lib/i18n";
import { useLandingI18n } from "@/components/i18n-provider";

export function LanguageSwitcher({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const { language, setLanguage } = useLandingI18n();
  return (
    <div className="inline-flex rounded-full border border-white/15 p-0.5" role="group" aria-label="Language">
      {LANDING_LANGS.map((item) => (
        <button
          key={item.code}
          type="button"
          onClick={() => setLanguage(item.code)}
          aria-pressed={language === item.code}
          className={`rounded-full px-2 py-1 text-[11px] font-bold ${
            language === item.code
              ? "bg-white text-[#102033]"
              : tone === "light"
                ? "text-slate-600"
                : "text-[#c5d0e0]"
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
