import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { Plus_Jakarta_Sans } from "next/font/google";
import { LandingI18nProvider } from "@/components/i18n-provider";
import { landingT, normalizeLandingLang } from "@/lib/i18n";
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

const LANG_BOOT = `(function(){try{var l=localStorage.getItem("app_language");if(l!=="ru"&&l!=="en"&&l!=="uz"){var m=document.cookie.match(/(?:^|; )app_language=(uz|ru|en)(?:;|$)/);l=m?m[1]:"";}if(l==="ru"||l==="en"||l==="uz"){document.documentElement.lang=l;}}catch(e){}})();`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const lang = normalizeLandingLang(jar.get("app_language")?.value);
  return (
    <html lang={lang} className={sans.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LANG_BOOT }} />
      </head>
      <body className={`${sans.className} antialiased`}>
        <LandingI18nProvider initialLang={lang}>{children}</LandingI18nProvider>
      </body>
    </html>
  );
}
