"use client";

import { CalendarDays, ChartColumn, FileImage, Shield, Smile, UserRound } from "lucide-react";
import { useLandingI18n } from "@/components/i18n-provider";
import { landingSections } from "@/lib/sections";

const ICONS = [UserRound, CalendarDays, Smile, FileImage, ChartColumn, Shield];

export function Features() {
  const { language } = useLandingI18n();
  const copy = landingSections(language);
  return (
    <section className="py-8" aria-labelledby="features-title">
      <div className="mx-auto max-w-6xl px-4">
        <p className="inline-flex items-center gap-2 rounded-full border border-[#1760ff]/40 bg-[#1760ff]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9db7ff]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#1760ff]" />
          {copy.featuresEyebrow}
        </p>
        <h2 id="features-title" className="mt-5 max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          {copy.featuresTitle}
        </h2>
        <ul className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {copy.features.map((feature, index) => {
            const Icon = ICONS[index] || UserRound;
            return (
            <li key={feature.title} className="rounded-2xl border border-line bg-surface p-5">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#1760ff]/15 text-[#8eb4ff]">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <h3 className="mt-4 text-xl font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-mute">{feature.text}</p>
            </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
