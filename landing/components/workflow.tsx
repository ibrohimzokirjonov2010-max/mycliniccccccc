"use client";

import { useLandingI18n } from "@/components/i18n-provider";
import { landingSections } from "@/lib/sections";

export function Workflow() {
  const { language } = useLandingI18n();
  const copy = landingSections(language);
  return (
    <section id="imkoniyatlar" className="scroll-mt-24 py-20" aria-labelledby="flow-title">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mx-auto max-w-2xl text-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-[#1760ff]/40 bg-[#1760ff]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9db7ff]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1760ff]" />
            {copy.flowEyebrow}
          </p>
          <h2 id="flow-title" className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl">{copy.flowTitle}</h2>
          <p className="mt-4 text-lg text-mute">{copy.flowText}</p>
        </div>
        <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {copy.steps.map((step) => (
            <li key={step.n} className="rounded-2xl border border-line bg-surface p-5">
              <p className="text-xs font-semibold text-[#1760ff]">{step.n}</p>
              <h3 className="mt-4 text-2xl font-semibold tracking-tight">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-mute">{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
