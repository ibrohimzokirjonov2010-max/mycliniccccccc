import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { WaitingBody } from "@/components/pay-pages";
import { landingT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: landingT("uz", "metaPayWaitTitle"),
  robots: { index: false, follow: false },
};

export default async function WaitingPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order = "" } = await searchParams;
  return (
    <>
      <Header />
      <WaitingBody order={order} />
      <Footer />
    </>
  );
}
