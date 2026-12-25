"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLandingI18n } from "@/components/i18n-provider";

export function PaymentWait({ orderId }: { orderId: string }) {
  const router = useRouter();
  const { t } = useLandingI18n();
  const [note, setNote] = useState(t("payWaitChecking"));

  useEffect(() => {
    let attempts = 0;
    let timer = 0;
    const tick = async () => {
      attempts += 1;
      const response = await fetch(`/api/orders/${orderId}`, { cache: "no-store" });
      if (response.status === 404) {
        setNote(t("payWaitMissing"));
        return;
      }
      if (!response.ok) return;
      const data = (await response.json()) as { status?: string; token?: string };
      if (data.status === "active") {
        const token = data.token ? `&token=${encodeURIComponent(data.token)}` : "";
        router.replace("/tolov/muvaffaqiyat" + `?order=${orderId}${token}`);
        return;
      }
      if (data.status === "cancelled") {
        setNote(t("payWaitCancelled"));
        return;
      }
      if (attempts >= 30) setNote(t("payWaitLate"));
      else timer = window.setTimeout(tick, 2000);
    };
    void tick();
    return () => window.clearTimeout(timer);
  }, [orderId, router, t]);

  return <p className="text-lg text-mute">{note}</p>;
}
