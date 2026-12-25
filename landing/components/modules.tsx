"use client";

import { useState } from "react";
import { useLandingI18n } from "@/components/i18n-provider";
import { landingSections } from "@/lib/sections";

export function Modules() {
  const { language } = useLandingI18n();
  const copy = landingSections(language);
  const tabs = copy.modules;
  const [active, setActive] = useState(tabs[0].id);
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];
  return (
    <section id="modullar" className="scroll-mt-24 py-20" aria-labelledby="modules-title">
      <div className="mx-auto max-w-6xl px-4">
        <h2 id="modules-title" className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">{copy.modulesTitle}</h2>
        <div className="mt-10 grid gap-4 lg:grid-cols-[280px_1fr]">
          <div className="flex gap-2 overflow-x-auto lg:flex-col" role="tablist" aria-label={copy.modulesAria}>
            {tabs.map((tab) => {
              const selected = tab.id === current.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`shrink-0 rounded-xl border px-4 py-3 text-left text-sm font-semibold lg:w-full ${selected ? "border-[#1760ff] bg-[#1760ff] text-white" : "border-line bg-surface text-[#d5deea]"}`}
                  onClick={() => setActive(tab.id)}
                >
                  {tab.title}
                </button>
              );
            })}
          </div>
          <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6" role="tabpanel">
            <h3 className="text-2xl font-semibold">{current.title}</h3>
            <p className="mt-2 max-w-xl text-mute">{current.text}</p>
            <ul className="mt-6 divide-y divide-white/10 rounded-xl border border-white/10">
              {current.rows.map((row) => (
                <li key={row[0]} className="grid grid-cols-[1.4fr_.8fr_.6fr] gap-2 px-4 py-3 text-sm">
                  <span className="font-medium">{row[0]}</span>
                  <span className="text-mute">{row[1]}</span>
                  <span className="text-right text-[#9db7ff]">{row[2]}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
