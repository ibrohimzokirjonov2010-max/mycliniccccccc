const LOCAL_HOST = /^(localhost|127\.0\.0\.1)$/i;

function pageHostname(explicit) {
  if (explicit) return String(explicit);
  if (typeof window !== 'undefined' && window.location?.hostname) return window.location.hostname;
  return '';
}

function isLocalHostname(hostname) {
  return LOCAL_HOST.test(String(hostname || ''));
}

function isLocalUrl(url) {
  try {
    return LOCAL_HOST.test(new URL(url).hostname);
  } catch {
    return /localhost|127\.0\.0\.1/i.test(String(url || ''));
  }
}

/**
 * Messaging calls use VITE_BACKEND_URL when it is a real server.
 * Production never falls back to http://localhost:3000.
 * An empty base means a same-origin relative path.
 */
export function resolveMessagingBaseUrl({
  backendUrl = '',
  hostname,
} = {}) {
  const configured = String(backendUrl || '').trim().replace(/\/$/, '');
  const host = pageHostname(hostname);
  if (!configured) return '';
  if (isLocalUrl(configured) && !isLocalHostname(host) && host) return '';
  return configured;
}

export function messagingUrl(path, options = {}) {
  const base = resolveMessagingBaseUrl(options);
  const suffix = String(path || '');
  if (!suffix) return base;
  const normalized = suffix.startsWith('/') ? suffix : `/${suffix}`;
  return `${base}${normalized}`;
}

export function readMessagingEnv(env = {}) {
  return {
    backendUrl: env.VITE_BACKEND_URL || '',
  };
}

/** Parse a sent-messages response. HTML or a network miss is an empty list. */
export function sentMessagesFromResponse(ok, body) {
  if (!ok) return [];
  if (Array.isArray(body)) return body;
  if (body && Array.isArray(body.messages)) return body.messages;
  return [];
}
