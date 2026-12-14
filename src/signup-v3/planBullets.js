import { PLAN_FEATURES } from '../lib/planAccess.js';

/** Labels for features planAccess.js actually gates. Marketing claims stay out. */
export const GATED_FEATURE_LABELS = {
  patients: 'Bemorlar',
  appointments: 'Uchrashuvlar',
  payments: "To'lovlar",
  recalls: 'Qayta chaqirish',
  settings: 'Sozlamalar',
  services: 'Xizmatlar',
  treatment_plans: 'Davolash rejalari',
  debts: 'Qarzlar',
  leads: 'Lidlar',
  expenses: 'Xarajatlar',
  payroll: 'Ish haqi',
  inventory: 'Ombor',
  reports: 'Hisobotlar',
  no_show: 'Kelmaganlar',
  treatment_tracking: 'Davolash kuzatuvi',
  technicians: 'Laboratoriya',
  staff: 'Xodimlar',
  implants: 'Implantlar',
  marketing: 'Marketing',
  cases: 'Davolash natijalari',
  doctor_accounts: 'Shifokor hisobi',
  branches: 'Filiallar',
};

const LOWER = { pro: 'basic', premium: 'pro' };

export const PLAN_BULLET_PREVIEW = 3;

export function planBulletWindow(bullets, expanded = false) {
  const list = Array.isArray(bullets) ? bullets : [];
  const hiddenCount = Math.max(0, list.length - PLAN_BULLET_PREVIEW);
  const canToggle = hiddenCount > 0;
  return {
    shown: expanded && canToggle ? list : list.slice(0, PLAN_BULLET_PREVIEW),
    hiddenCount,
    canToggle,
  };
}

/** Expand or collapse one plan's list. Does not touch which plan is selected. */
export function togglePlanDetails(event, id, setOpen) {
  event.stopPropagation();
  setOpen((prev) => ({ ...prev, [id]: !prev[id] }));
}

export function gatedPlanBullets(planId) {
  const own = PLAN_FEATURES[planId] || [];
  const below = new Set(PLAN_FEATURES[LOWER[planId]] || []);
  return own
    .filter((feature) => !below.has(feature))
    .map((feature) => GATED_FEATURE_LABELS[feature])
    .filter(Boolean);
}
