/** Profile tabs that were removed from Bemor profili. Old URLs fall back to the tooth chart. */
export const REMOVED_PATIENT_PROFILE_TABS = new Set(['xray', 'xrays', 'photos', 'consent']);

const MOBILE_PROFILE_TABS = new Set(['tarix', 'plan', 'payments', 'implant']);

export function normalizeMobileProfileTab(raw) {
  const tab = String(raw || '').trim();
  if (MOBILE_PROFILE_TABS.has(tab)) return tab;
  return 'main';
}

export function normalizeDesktopProfileTab(raw) {
  const tab = String(raw || '').trim();
  if (!tab || REMOVED_PATIENT_PROFILE_TABS.has(tab)) return 'info';
  return tab;
}
