/** Auth screens, including password reset and the signup flow. */
const AUTH_ROUTE = /^\/(login|register|reset|forgot|signup)(\/|$)/;

export function isAuthRoute(pathname) {
  return AUTH_ROUTE.test(String(pathname || ''));
}

/** The push banner is only for a signed-in session, and never on an auth screen. */
export function shouldShowPushPrompt({ isAuthenticated, pathname, permission }) {
  if (!isAuthenticated) return false;
  if (isAuthRoute(pathname)) return false;
  return permission === 'default';
}
