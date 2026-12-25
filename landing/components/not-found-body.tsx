"use client";

import { Button } from "@/components/ui/button";
import { useLandingI18n } from "@/components/i18n-provider";

export function NotFoundBody() {
  const { t } = useLandingI18n();
  return (
    <main className="bg-paper px-4 py-24 text-center">
      <h1 className="font-display text-5xl">{t("notFound")}</h1>
      <Button asChild className="mt-6"><a href="/">{t("home")}</a></Button>
    </main>
  );
}
