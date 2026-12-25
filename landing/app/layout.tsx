import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Plus_Jakarta_Sans } from "next/font/google";
import { LandingI18nProvider } from "@/components/i18n-provider";
import { landingT } from "@/lib/i18n";
import "./globals.css";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: {
    default: landingT("uz", "metaTitle"),
    template: "%s · EvroDent",
  },
  description: landingT("uz", "metaDescription"),
  keywords: [
    landingT("uz", "metaKeywordCrm"),
    landingT("uz", "metaKeywordClinic"),
    landingT("uz", "metaKeywordImplant"),
    landingT("uz", "metaKeywordQueue"),
    landingT("uz", "metaKeywordApp"),
    "Payme",
    "Click",
    "EvroDent",
  ],
  openGraph: {
    title: landingT("uz", "metaOgTitle"),
    description: landingT("uz", "metaOgDescription"),
    locale: "uz_UZ",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uz" className={sans.variable}>
      <body className={`${sans.className} antialiased`}>
        <LandingI18nProvider>{children}</LandingI18nProvider>
      </body>
    </html>
  );
}
