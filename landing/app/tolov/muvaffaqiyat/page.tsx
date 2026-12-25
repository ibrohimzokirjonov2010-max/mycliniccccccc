import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { SuccessBody } from "@/components/pay-pages";
import { getLicense, getOrder } from "@/lib/billing";
import { landingT } from "@/lib/i18n";
import { verifyLicense, type LicenseToken } from "@/lib/token";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: landingT("uz", "metaPaySuccessTitle"),
  robots: { index: false, follow: false },
};

function readToken(token: string): LicenseToken | null {
  if (!token) return null;
  try {
    return verifyLicense(token);
  } catch {
    return null;
  }
}

export default async function SuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; token?: string }>;
}) {
  const { order: orderId = "", token = "" } = await searchParams;
  const order = orderId ? await getOrder(orderId) : null;
  const stored = order?.licenseId ? await getLicense(order.licenseId) : null;
  const signed = readToken(token);
  const active = stored?.status === "active" ? stored : signed;
  const cancelled = stored?.status === "cancelled" || order?.status === "cancelled";

  return (
    <>
      <Header />
      <SuccessBody
        active={active && !cancelled ? {
          planName: active.planName,
          name: active.name,
          key: active.key,
          expiresAt: active.expiresAt,
          amountUzs: "amountUzs" in active ? active.amountUzs : undefined,
        } : null}
        cancelled={Boolean(cancelled)}
        orderId={orderId}
      />
      <Footer />
    </>
  );
}
