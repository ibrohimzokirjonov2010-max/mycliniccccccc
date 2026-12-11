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

/**
 * Production uses VITE_SIGNUP_V3. A non-production build can open the same
 * flow with ?v3=1. The query is ignored when the preview flag is off,
 * which includes every production build.
 */
export function showSignupV3({ flag = SIGNUP_V3, preview = SIGNUP_V3_PREVIEW, search = '' } = {}) {
  if (flag) return true;
  if (!preview) return false;
  return new URLSearchParams(String(search).replace(/^\?/, '')).get('v3') === '1';
}

export { UZ_CITIES } from '../lib/uzCities.js';
