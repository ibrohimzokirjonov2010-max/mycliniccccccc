import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Pricing } from "@/components/pricing";
import { landingT } from "@/lib/i18n";

export const metadata: Metadata = {
  title: landingT("uz", "metaPricingTitle"),
  description: landingT("uz", "metaPricingDescription"),
  alternates: { canonical: "/tariflar" },
};

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-[#f4f7fb] text-[#102033]">
      <Header tone="light" />
      <main>
        <Pricing standalone />
      </main>
      <Footer />
    </div>
  );
}
