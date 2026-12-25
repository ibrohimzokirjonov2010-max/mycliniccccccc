"use client";

import { Button } from "@/components/ui/button";
import { CheckoutForm } from "@/components/checkout-form";
import { useLandingI18n } from "@/components/i18n-provider";
import { PaymentWait } from "@/components/payment-status";
import { formatUzs } from "@/config/tariffs";
import { appUrl } from "@/lib/utils";

export function WaitingBody({ order }: { order: string }) {
  const { t } = useLandingI18n();
  return (
    <main className="bg-paper px-4 py-20">
      <div className="mx-auto max-w-lg rounded-3xl border border-line bg-surface p-8 shadow-card">
        <h1 className="font-display text-4xl">{t("payWaitTitle")}</h1>
        {order ? <div className="mt-4"><PaymentWait orderId={order} /></div> : <p className="mt-4 text-mute">{t("orderMissing")}</p>}
      </div>
    </main>
  );
}

export function BuyBody({ planId }: { planId: string }) {
  const { t } = useLandingI18n();
  return (
    <main className="bg-paper px-4 py-16">
      <div className="mx-auto max-w-md rounded-3xl border border-line bg-surface p-6 shadow-card">
        <h1 className="mb-4 font-display text-4xl">{t("buyTitle")}</h1>
        <CheckoutForm planId={planId} />
      </div>
    </main>
  );
}

export function SuccessBody({
  active,
  cancelled,
  orderId,
}: {
  active: {
    planName: string;
    name: string;
    key: string;
    expiresAt: string;
    amountUzs?: number;
  } | null;
  cancelled: boolean;
  orderId: string;
}) {
  const { t, language } = useLandingI18n();
  const locale = language === "ru" ? "ru-RU" : language === "en" ? "en-GB" : "uz-UZ";
  return (
    <main className="bg-paper px-4 py-16">
      <div className="mx-auto max-w-lg rounded-3xl border border-line bg-surface p-8 shadow-card">
        {active && !cancelled ? (
          <>
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal">{t("payOpened")}</p>
            <h1 className="mt-2 font-display text-5xl">{active.planName}</h1>
            <p className="mt-3 text-lg text-mute">{t("licenseActive", { name: active.name })}</p>
            <p className="mt-6 rounded-2xl bg-paper px-4 py-3 font-semibold tracking-wide">{active.key}</p>
            <p className="mt-3 text-sm text-mute">{t("validUntil", { date: new Date(active.expiresAt).toLocaleDateString(locale) })}</p>
            {typeof active.amountUzs === "number" ? <p className="text-sm text-mute">{t("amountSom", { amount: formatUzs(active.amountUzs) })}</p> : null}
            <Button asChild size="lg" className="mt-8">
              <a href={appUrl()}>{t("enterSystem")}</a>
            </Button>
          </>
        ) : cancelled ? (
          <>
            <h1 className="font-display text-4xl">{t("payCancelled")}</h1>
            <p className="mt-3 text-mute">{t("planNotOpenedRetry")}</p>
            <Button asChild className="mt-6" variant="outline"><a href="/tariflar">{t("backToPricing")}</a></Button>
          </>
        ) : (
          <>
            <h1 className="font-display text-4xl">{t("payNotFound")}</h1>
            <p className="mt-3 text-mute">{t("payNotFoundHint")}</p>
            {orderId ? <Button asChild className="mt-6"><a href={"/tolov/kutilmoqda" + `?order=${orderId}`}>{t("waitConfirm")}</a></Button> : null}
          </>
        )}
      </div>
    </main>
  );
}
