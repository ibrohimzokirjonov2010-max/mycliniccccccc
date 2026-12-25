"use client";

import { useLandingI18n } from "@/components/i18n-provider";
import { landingSections } from "@/lib/sections";

export function About() {
  const { language } = useLandingI18n();
  const copy = landingSections(language);
  return (
    <section id="biz-haqimizda" className="scroll-mt-24 bg-[#efeae0] py-20">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 md:grid-cols-[1.1fr_.9fr] md:items-center">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal">{copy.aboutEyebrow}</p>
          <h2 className="mt-2 font-display text-4xl leading-tight sm:text-5xl">{copy.aboutTitle}</h2>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-mute">
            {copy.aboutText}
          </p>
        </div>
        <ul className="grid gap-3">
          {copy.aboutItems.map((item) => (
            <li key={item.title} className="rounded-2xl bg-white px-5 py-4">
              <p className="font-semibold">{item.title}</p>
              <p className="text-sm text-mute">{item.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
