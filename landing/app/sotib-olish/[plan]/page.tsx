import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { BuyBody } from "@/components/pay-pages";
import { getTariff, TARIFFS } from "@/config/tariffs";
import { landingT } from "@/lib/i18n";

export function generateStaticParams() {
  return TARIFFS.map((plan) => ({ plan: plan.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ plan: string }> }): Promise<Metadata> {
  const { plan } = await params;
  const tariff = getTariff(plan);
  if (!tariff) return { title: landingT("uz", "metaPlanFallback") };
  return { title: landingT("uz", "metaBuyTitle", { plan: tariff.name }) };
}

export default async function BuyPage({ params }: { params: Promise<{ plan: string }> }) {
  const { plan } = await params;
  if (!getTariff(plan)) notFound();
  return (
    <>
      <Header />
      <BuyBody planId={plan} />
      <Footer />
    </>
  );
}
