/**
 * EvroDent tariffs sold to stomatology clinic owners.
 * Prices and CRM plan ids live in shifo-tariffs.json.
 * Payme tiyin = UZS × 100. Yearly checkout is 10 months (2 months free).
 */
import catalog from "./shifo-tariffs.json";

export type PlanId = "basic" | "pro" | "premium";
export type CrmPlan = "basic" | "pro" | "premium";
export type BillingCycle = "month" | "year";

const ALIASES: Record<string, PlanId> = {
  start: "basic",
  klinika: "premium",
};

const FEATURE_IDS: Record<PlanId, string[]> = {
  basic: ["calendar", "patients", "history", "plans", "payments", "services", "phone"],
  pro: ["all", "implant", "staff", "stock", "leads", "marketing", "doctor"],
  premium: ["all", "manager", "migrate", "train", "setup"],
};

export const TARIFF_CATALOG = catalog;

export function canonicalPlanId(id: string): PlanId | null {
  const raw = String(id || "").trim().toLowerCase();
  if (raw === "basic" || raw === "pro" || raw === "premium") return raw;
  return ALIASES[raw] ?? null;
}

export const TARIFFS: Array<{
  id: PlanId;
  name: string;
  priceUzs: number;
  period: string;
  recommended: boolean;
  crmPlan: CrmPlan;
  audience: string;
  features: { id: string; label: string }[];
}> = catalog.tariffs
  .filter((plan) => plan.id !== "trial")
  .map((plan) => {
    const id = canonicalPlanId(plan.id);
    if (!id) throw new Error(`Unknown landing tariff: ${plan.id}`);
    const crm = plan.crmPlan === "premium" || plan.crmPlan === "pro" || plan.crmPlan === "basic" ? plan.crmPlan : "basic";
    return {
      id,
      name: plan.name,
      priceUzs: plan.priceUzs,
      period: plan.period,
      recommended: plan.recommended,
      crmPlan: crm,
      audience: "",
      features: FEATURE_IDS[id].map((featureId) => ({ id: featureId, label: featureId })),
    };
  });

export const LICENSE_DAYS = catalog.licenseDays;
export const TRIAL_DAYS = catalog.trialDays;
export const YEARLY_MONTHS = catalog.yearlyMonthsCharged || 10;

export function crmPlanForTariff(planId: string): CrmPlan {
  const id = canonicalPlanId(planId);
  const row = id ? catalog.tariffs.find((plan) => plan.id === id) : catalog.tariffs.find((plan) => plan.id === planId);
  if (row?.crmPlan === "premium" || row?.crmPlan === "pro" || row?.crmPlan === "basic") return row.crmPlan;
  if (planId === "trial") return "basic";
  return "basic";
}

export function getTariff(id: string) {
  const canonical = canonicalPlanId(id);
  if (!canonical) return null;
  return TARIFFS.find((plan) => plan.id === canonical) ?? null;
}

export function catalogMonthly(planId: string) {
  return getTariff(planId)?.priceUzs ?? catalog.legacyPortalMonthlyFee.basic;
}

export function chargeAmount(planId: string, cycle: BillingCycle = "month") {
  const monthly = catalogMonthly(planId);
  return cycle === "year" ? monthly * YEARLY_MONTHS : monthly;
}

export function formatUzs(amount: number) {
  return new Intl.NumberFormat("fr-FR").format(amount).replace(/\u202f/g, " ").replace(/\u00a0/g, " ");
}
