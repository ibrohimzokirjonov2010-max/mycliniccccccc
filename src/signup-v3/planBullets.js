import { PLAN_FEATURES } from '../lib/planAccess.js';
import { translate } from '../i18n/translate.js';

const FEATURE_LABEL_KEYS = {
  patients: 'navigation.patients',
  appointments: 'navigation.appointments',
  payments: 'navigation.payments',
  recalls: 'navigation.recalls',
  settings: 'navigation.settings',
  services: 'navigation.services',
  treatment_plans: 'navigation.treatmentPlans',
  debts: 'navigation.debts',
  leads: 'navigation.leads',
  expenses: 'navigation.expenses',
  payroll: 'navigation.payroll',
  inventory: 'navigation.inventory',
  reports: 'navigation.reports',
  no_show: 'navigation.noShow',
  treatment_tracking: 'navigation.treatmentTracking',
  technicians: 'navigation.technicians',
  staff: 'navigation.staff',
  implants: 'navigation.implants',
  marketing: 'navigation.marketing',
  cases: 'navigation.cases',
  doctor_accounts: 'remaining.signup.doctorAccounts',
  branches: 'settings.tabs.branches',
};

/** Labels for features planAccess.js actually gates. Marketing claims stay out. */
export const GATED_FEATURE_LABELS = {};
for (const feature of Object.keys(FEATURE_LABEL_KEYS)) {
  Object.defineProperty(GATED_FEATURE_LABELS, feature, {
    enumerable: true,
    configurable: true,
    get() { return translate(FEATURE_LABEL_KEYS[feature]); },
  });
}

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
