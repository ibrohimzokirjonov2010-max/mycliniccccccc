/**
 * EvroDent product brand.
 * Chrome (sidebar, top bar, mobile header, superadmin) always shows BRAND_TITLE.
 * Legacy product names stored on a clinic are displayed as EvroDent; real clinic names stay.
 */
export const BRAND_NAME = 'EvroDent';
export const BRAND_TITLE = 'EvroDent';
export const BRAND_LOCKUP = 'EvroDent CRM';

const LEGACY_BRAND = /^(?:shifo(?:\s*crm)?|my\s*clinic(?:\s*crm)?|myclinic(?:dent)?|denta\s*crm|dentacrm)$/i;

export function isLegacyBrandName(name) {
  return LEGACY_BRAND.test(String(name || '').trim());
}

/** User-visible clinic label. Old product names become EvroDent; a real clinic name is kept. */
export function displayBrandName(name, fallback = BRAND_NAME) {
  const raw = String(name || '').trim();
  if (!raw || isLegacyBrandName(raw)) return fallback;
  return raw;
}
