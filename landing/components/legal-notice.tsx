"use client";

import { useLandingI18n } from "@/components/i18n-provider";

export function LegalNotice() {
  const { t, language } = useLandingI18n();
  if (language === "uz") return null;
  return <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">{t("legalNotice")}</p>;
}

export function LegalTitle({ kind }: { kind: "privacy" | "offer" }) {
  const { t } = useLandingI18n();
  return <h1 className="font-display text-5xl">{kind === "privacy" ? t("privacyTitle") : t("offerTitle")}</h1>;
}
