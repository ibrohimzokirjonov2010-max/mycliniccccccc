import { LandingPage } from "@/components/landing-page";
import { TARIFFS } from "@/config/tariffs";
import { landingT } from "@/lib/i18n";

export default function HomePage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "EvroDent",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    inLanguage: "uz",
    description: landingT("uz", "metaHomeDescription"),
    offers: TARIFFS.map((plan) => ({
      "@type": "Offer",
      name: plan.name,
      price: plan.priceUzs,
      priceCurrency: "UZS",
    })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <LandingPage />
    </>
  );
}
