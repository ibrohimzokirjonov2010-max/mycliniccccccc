import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Plus_Jakarta_Sans } from "next/font/google";
import { LandingI18nProvider } from "@/components/i18n-provider";
import "./globals.css";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: {
    default: "EvroDent — stomatolog klinikasi uchun bemor, implant va to'lov tizimi",
    template: "%s · EvroDent",
  },
  description:
    "Stomatologiya klinikasi uchun operatsion tizim: bemor kartasi, navbat, implant, to'lov va hisobot. 14 kunlik bepul sinov, keyin Payme yoki Click.",
  keywords: [
    "stomatolog CRM",
    "klinika CRM",
    "implant moduli",
    "bemor navbat",
    "stomatologiya dasturi",
    "Payme",
    "Click",
    "EvroDent",
  ],
  openGraph: {
    title: "EvroDent — klinika chalkashligi tugadi",
    description: "Bemor, implant, to'lov va navbat bitta stomatolog CRM da.",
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
