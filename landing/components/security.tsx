"use client";

import { useLandingI18n } from "@/components/i18n-provider";
import { landingSections } from "@/lib/sections";

export function Security() {
  const { language } = useLandingI18n();
  const copy = landingSections(language);
  return (
    <section id="xavfsizlik" className="scroll-mt-24 bg-cream py-20">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 lg:grid-cols-[0.8fr_1.2fr] lg:items-end">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal">{copy.securityEyebrow}</p>
          <h2 className="mt-2 font-display text-4xl leading-tight sm:text-5xl">{copy.securityTitle}</h2>
        </div>
        <ul className="grid gap-4 sm:grid-cols-3">
          {copy.securityItems.map((item) => (
            <li key={item.title} className="rise rounded-3xl border border-line bg-white p-5">
              <p className="font-display text-2xl">{item.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-mute">{item.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
