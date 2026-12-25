import { translate } from './appTranslate.js';

/** Production clinic CRM login. Doctors open this page with the issued username and password. */
export const PRODUCTION_CLINIC_LOGIN_URL = 'https://evrodent.uz/login';

function hostnameOf(origin) {
  try {
    return new URL(origin).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function isLocalHostname(hostname) {
  return hostname === 'localhost'
    || hostname === '127.0.0.1'
    || hostname === '[::1]'
    || hostname === '::1'
    || hostname.endsWith('.localhost');
}

function readOrigin(locationLike) {
  const loc = locationLike === undefined
    ? (typeof window !== 'undefined' ? window.location : null)
    : locationLike;
  return String(loc?.origin || '').trim().replace(/\/+$/, '');
}

/**
 * Login URL shown to a newly created doctor.
 * Browser deployments use `${origin}/login`. Missing origin and localhost
 * fall back to the public production login so a pasted message still opens.
 */
export function clinicStaffLoginUrl(locationLike) {
  const origin = readOrigin(locationLike);
  if (!origin) return PRODUCTION_CLINIC_LOGIN_URL;

  const withProtocol = origin.includes('://') ? origin : `https://${origin}`;
  const hostname = hostnameOf(withProtocol);
  if (!hostname || isLocalHostname(hostname)) return PRODUCTION_CLINIC_LOGIN_URL;

  try {
    return `${new URL(withProtocol).origin}/login`;
  } catch {
    return PRODUCTION_CLINIC_LOGIN_URL;
  }
}

/** Clipboard text for Telegram/WhatsApp: site, clinic ID, username, and password. */
export function doctorCredentialsClipboardText({ clinicId, username, password, loginUrl } = {}) {
  const url = String(loginUrl || clinicStaffLoginUrl()).trim() || PRODUCTION_CLINIC_LOGIN_URL;
  return [
    translate('remaining.lib.loginLink', { url }),
    translate('remaining.lib.clinicIdLine', { id: String(clinicId || '').trim() }),
    translate('remaining.lib.loginLine', { username: String(username || '').trim() }),
    translate('remaining.lib.passwordLine', { password: String(password || '').trim() }),
  ].join('\n');
}
