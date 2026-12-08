/** Client mirror of the server flag SIGNUP_V3. Default off. */
export const SIGNUP_V3 = ['1', 'true', 'yes'].includes(String(import.meta.env?.VITE_SIGNUP_V3 || '').toLowerCase());

export { UZ_CITIES } from '@/lib/uzCities';
