"use client";

import { IconDoc, IconFolder, IconPhone, IconTooth } from "@/components/icons";
import { SolutionBoards } from "@/components/product-views";
import { useLandingI18n } from "@/components/i18n-provider";
import { landingSections } from "@/lib/sections";

const ICONS = [<IconFolder key="folder" />, <IconTooth key="tooth" />, <IconDoc key="doc" />, <IconPhone key="phone" />];

export function ProblemSolution() {
  const { language } = useLandingI18n();
  const copy = landingSections(language);
  return (
    <section id="modullar" className="scroll-mt-24 bg-cream">
      <div className="grid lg:grid-cols-[minmax(280px,0.78fr)_1.22fr]">
        <div className="bg-deep px-6 py-14 text-white sm:px-10 lg:px-12">
          <p className="text-sm font-bold tracking-wide text-[#9ee8e0]">{copy.problemEyebrow}</p>
          <h2 className="mt-4 max-w-sm font-display text-4xl leading-[1.05] sm:text-5xl">{copy.problemTitle}</h2>
          <p className="mt-4 max-w-sm text-lg text-[#d5ebe7]">{copy.problemText}</p>
          <ul className="mt-10 space-y-6">
            {copy.problems.map((item, index) => (
              <li key={item.title} className="flex gap-4">
                {ICONS[index]}
                <div>
                  <p className="font-semibold">{item.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-[#c5ddd8]">{item.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="bg-[#f6f1e7] px-4 py-12 sm:px-8 lg:px-10">
          <h2 className="mb-6 text-center font-display text-3xl text-teal-ink sm:text-4xl">{copy.solutionTitle}</h2>
          <SolutionBoards />
        </div>
      </div>
    </section>
  );
}
