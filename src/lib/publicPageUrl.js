/** One public clinic URL. Preview, slug prefix, copy, and QR all use this origin. */

export function publicPageOrigin() {
  const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};
  const configured = String(env.VITE_PUBLIC_PAGE_ORIGIN || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
  return 'https://app-shahobidin-4.vercel.app';
}

export function publicPageUrl(slug) {
  const clean = String(slug || 'klinika').trim().replace(/^\/+|\/+$/g, '') || 'klinika';
  return `${publicPageOrigin()}/p/${clean}`;
}

export function publicPagePrefix() {
  return `${publicPageOrigin().replace(/^https?:\/\//, '')}/p/`;
}
