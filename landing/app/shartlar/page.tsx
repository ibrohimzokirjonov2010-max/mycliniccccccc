import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { LegalNotice, LegalTitle } from "@/components/legal-notice";
import { formatUzs, TARIFFS } from "@/config/tariffs";

export const metadata: Metadata = { title: "Ommaviy oferta", alternates: { canonical: "/shartlar" } }; // i18n-allow: official legal title

export default function TermsPage() {
  return (
    <>
      <Header />
      <main className="bg-paper px-4 py-16">
        <article className="mx-auto max-w-2xl space-y-4 text-base leading-relaxed">
          <LegalTitle kind="offer" />
          <LegalNotice />
          <p>My Clinic oylik litsenziyasi stomatologiya klinikasi uchun dasturiy ta&apos;minotdir. Narxlar so&apos;mda, oyiga:</p> {/* i18n-allow: official legal body */}
          <ul className="list-disc pl-5">
            {TARIFFS.map((plan) => (
              <li key={plan.id}>{plan.name} — {formatUzs(plan.priceUzs)} so&apos;m</li> // i18n-allow: official legal body
            ))}
          </ul>
          <p>Litsenziya Payme yoki Click to&apos;lovi tasdiqlangandan keyin 30 kunga ochiladi. Merchant kalitlari ulanmagan demo to&apos;lov haqiqiy pul yechmaydi.</p> {/* i18n-allow: official legal body */}
          <p>To&apos;lov tizimi tranzaksiyani bekor qilsa, ochilgan litsenziya yopiladi. Aloqa: hello@shifo.uz.</p> {/* i18n-allow: official legal body */}
        </article>
      </main>
      <Footer />
    </>
  );
}
