"use client";

import { Logo } from "@/components/icons";
import { Separator } from "@/components/ui/separator";
import { useLandingI18n } from "@/components/i18n-provider";
import { appLabel, appUrl, crmLoginUrl } from "@/lib/utils";

export function Footer() {
  const { t } = useLandingI18n();
  return (
    <footer className="border-t border-white/10">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <Logo />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-mute">
            {t("footerBlurb")}
          </p>
        </div>
        <div>
          <p className="font-semibold">{t("pages")}</p>
          <ul className="mt-3 space-y-2 text-sm text-mute">
            <li><a className="hover:text-white" href="/#imkoniyatlar">{t("navFeatures")}</a></li>
            <li><a className="hover:text-white" href="/#modullar">{t("navModules")}</a></li>
            <li><a className="hover:text-white" href="/tariflar">{t("navPricing")}</a></li>
            <li><a className="hover:text-white" href="/#savollar">{t("navFaq")}</a></li>
            <li><a className="hover:text-white" href={appUrl()}>{appLabel()}</a></li>
          </ul>
        </div>
        <div>
          <p className="font-semibold">{t("contactDocs")}</p>
          <ul className="mt-3 space-y-2 text-sm text-mute">
            <li><a className="hover:text-white" href="/#aloqa">{t("navContact")}</a></li>
            <li><a className="hover:text-white" href="mailto:hello@shifo.uz">hello@shifo.uz</a></li>
            <li><a className="hover:text-white" href="/maxfiylik">{t("privacy")}</a></li>
            <li><a className="hover:text-white" href="/shartlar">{t("offer")}</a></li>
            <li><a className="hover:text-white" href={crmLoginUrl()}>{t("login")}</a></li>
          </ul>
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-4">
        <Separator className="bg-white/10" />
        <p className="py-5 text-xs text-mute">© {new Date().getFullYear()} EvroDent. {t("rights")}</p>
      </div>
    </footer>
  );
}
