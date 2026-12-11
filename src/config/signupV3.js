/** Client mirror of the server flag SIGNUP_V3. Default off. */
export const SIGNUP_V3 = ['1', 'true', 'yes'].includes(String(import.meta.env?.VITE_SIGNUP_V3 || '').toLowerCase());

/**
 * Screen gallery for review. On a Vercel preview build VERCEL_ENV is "preview"
 * and the gallery is on. A production build (VERCEL_ENV=production) is off even
 * if the flag was copied. Locally it needs VITE_SIGNUP_V3_PREVIEW=1.
 */
export function signupV3PreviewEnabled(env = import.meta.env || {}) {
  const vercel = String(env.VITE_VERCEL_ENV || '');
  if (vercel === 'production') return false;
  if (vercel === 'preview') return true;
  return String(env.VITE_SIGNUP_V3_PREVIEW || '') === '1';
}

export const SIGNUP_V3_PREVIEW = signupV3PreviewEnabled();

export { UZ_CITIES } from '../lib/uzCities.js';
