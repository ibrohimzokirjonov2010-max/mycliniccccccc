/** One public name and one public host for clinic links. */

export const BRAND_NAME = 'My Clinic';
export const PUBLIC_HOST = 'app-shahobidin-4.vercel.app';
export const PUBLIC_ORIGIN = `https://${PUBLIC_HOST}`;

export function clinicPublicUrl(slug) {
  const clean = String(slug || '').trim().replace(/^\/+|\/+$/g, '');
  return clean ? `${PUBLIC_ORIGIN}/p/${clean}` : `${PUBLIC_ORIGIN}/p/`;
}

export function clinicPublicPath(slug) {
  const clean = String(slug || '').trim().replace(/^\/+|\/+$/g, '');
  return clean ? `/p/${clean}` : '/p/';
}

export function clinicIdentity(clinic) {
  if (!clinic) return { name: '', phone: '' };
  return {
    name: String(clinic.name || clinic.clinic_name || '').trim(),
    phone: String(clinic.phone || clinic.owner_phone || clinic.contact || '').trim(),
  };
}
