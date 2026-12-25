import type { LandingLang } from "@/lib/i18n";
import { landingSections } from "@/lib/sections";

export function landingTestimonials(lang: LandingLang) {
  return landingSections(lang).reviews;
}

export function landingFaqs(lang: LandingLang) {
  return landingSections(lang).faqs;
}

export function landingBenefits(lang: LandingLang) {
  return landingSections(lang).benefits;
}

export const testimonials = landingTestimonials("uz");
export const faqs = landingFaqs("uz");
export const benefits = landingBenefits("uz");
