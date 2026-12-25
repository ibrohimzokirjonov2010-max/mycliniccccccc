import type { Metadata } from "next";
import { Suspense } from "react";
import { RegisterWithPlan } from "@/components/auth-forms";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { landingT } from "@/lib/i18n";

export const metadata: Metadata = {
  title: landingT("uz", "metaRegisterTitle"),
  description: landingT("uz", "metaRegisterDescription"),
  alternates: { canonical: "/royxatdan-otish" },
};

export default function RegisterPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-3xl border border-line bg-surface p-6">
          <Suspense fallback={null}>
            <RegisterWithPlan />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  );
}
