/** Remaining mobile patient-card tabs after Rentgen and Rozilik were removed. */
export const MOBILE_PATIENT_TAB_IDS = ['tarix', 'plan', 'payments', 'implant'];

/** Query values that used to open the removed Rentgen / Rozilik views. */
export const REMOVED_PATIENT_TAB_IDS = [
  'xray',
  'xrays',
  'rentgen',
  'photos',
  'consent',
  'rozilik',
];

function normalizeTab(rawTab) {
  return String(rawTab || '').trim().toLowerCase();
}

/**
 * Mobile patient card: unknown, empty, or removed tabs fall back to Tish kartasi.
 */
export function resolveMobilePatientTab(rawTab) {
  const tab = String(rawTab || '').trim();
  if (MOBILE_PATIENT_TAB_IDS.includes(tab)) return tab;
  return 'main';
}

/**
 * Desktop patient card: removed Rentgen / Rozilik query values fall back to Tish kartasi.
 * Other existing tab ids stay as they are so remaining views keep working.
 */
export function resolveDesktopPatientTab(rawTab) {
  const tab = String(rawTab || '').trim();
  if (!tab) return 'info';
  if (REMOVED_PATIENT_TAB_IDS.includes(normalizeTab(tab))) return 'info';
  return tab;
}
