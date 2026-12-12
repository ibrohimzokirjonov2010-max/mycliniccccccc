/**
 * EvroDent product brand.
 * The sidebar and login lockup always show the product.
 * A clinic name slot shows the stored name. EvroDent is only the fallback when
 * that stored name is empty or exactly an old product brand.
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
