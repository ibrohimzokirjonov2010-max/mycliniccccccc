"use client";

import { useLandingI18n } from "@/components/i18n-provider";
import { landingSections } from "@/lib/sections";

export function Proof() {
  const { language } = useLandingI18n();
  const copy = landingSections(language);
  return (
    <section className="py-8" aria-labelledby="proof-title">
      <div className="mx-auto max-w-6xl px-4">
        <div className="rounded-3xl border border-line bg-surface px-6 py-10 sm:px-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9db7ff]">{copy.proofEyebrow}</p>
          <h2 id="proof-title" className="mt-3 max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">{copy.proofTitle}</h2>
          <p className="mt-3 max-w-2xl text-mute">{copy.proofText}</p>
          <ul className="mt-8 flex flex-wrap gap-2">
            {copy.cities.map((city) => (
              <li key={city} className="rounded-full border border-white/10 px-4 py-2 text-sm font-medium text-[#d5deea]">
                {city}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
