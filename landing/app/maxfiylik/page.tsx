import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { LegalNotice, LegalTitle } from "@/components/legal-notice";

export const metadata: Metadata = { title: "Maxfiylik siyosati", alternates: { canonical: "/maxfiylik" } }; // i18n-allow: official legal title

export default function PrivacyPage() {
  return (
    <>
      <Header />
      <main className="bg-paper px-4 py-16">
        <article className="prose mx-auto max-w-2xl space-y-4 text-base leading-relaxed">
          <LegalTitle kind="privacy" />
          <LegalNotice />
          <p>My Clinic landingi klinika egasidan tarif sotib olish yoki 14 kunlik sinov uchun ism, klinika yoki shifokor nomi, telefon yoki email va parol oladi. Parol bcrypt bilan xeshlangan holda saqlanadi.</p> {/* i18n-allow: official legal body */}
          <p>Karta raqami bu saytda kiritilmaydi va saqlanmaydi. To&apos;lov Payme yoki Click sahifasida amalga oshadi.</p> {/* i18n-allow: official legal body */}
          <p>Buyurtma, litsenziya kaliti va to&apos;lov identifikatori tarifni ochish uchun saqlanadi. Demo so&apos;rovlar aloqa uchun saqlanadi.</p> {/* i18n-allow: official legal body */}
          <p>Savol bo&apos;lsa: hello@shifo.uz.</p> {/* i18n-allow: official legal body */}
        </article>
      </main>
      <Footer />
    </>
  );
}
