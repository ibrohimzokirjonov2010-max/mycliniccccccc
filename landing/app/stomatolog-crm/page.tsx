import type { Metadata } from "next";
import { LandingPage } from "@/components/landing-page";
import { landingT } from "@/lib/i18n";

export const metadata: Metadata = {
  title: landingT("uz", "metaCrmTitle"),
  description: landingT("uz", "metaCrmDescription"),
  alternates: { canonical: "/stomatolog-crm" },
};

export default function KeywordLandingPage() {
  return <LandingPage />;
}
