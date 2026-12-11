const AUTH_ROUTE = /^\/(login|register|reset|forgot|signup)(\/|$)/;
const DISMISS_KEY = 'crm_push_prompt_dismissed';
const SESSION_KEY = 'crm_push_prompt_sessions';
const ACTION_KEY = 'crm_push_prompt_action';

export function isAuthRoute(pathname) {
  return AUTH_ROUTE.test(String(pathname || ''));
}

/**
 * Hide the prompt on auth screens and on the first visits.
 * Callers that only pass auth, path and permission keep the signed-in rule.
 */
export function shouldShowPushPrompt({ isAuthenticated, pathname, permission, sessions, hasAction, dismissed } = {}) {
  if (!isAuthenticated) return false;
  if (isAuthRoute(pathname)) return false;
  if (permission !== 'default') return false;
  if (dismissed) return false;
  if (sessions == null && hasAction == null) return true;
  return Number(sessions) >= 3 || hasAction === true;
}

let sessionRecorded = false;

export function recordPushSession() {
  if (typeof localStorage === 'undefined') return 1;
  if (sessionRecorded) return Number(localStorage.getItem(SESSION_KEY) || 1);
  sessionRecorded = true;
  const next = Number(localStorage.getItem(SESSION_KEY) || 0) + 1;
  localStorage.setItem(SESSION_KEY, String(next));
  return next;
}

export function markPushAction() {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(ACTION_KEY, '1');
}

export function pushPromptState() {
  if (typeof localStorage === 'undefined') return { sessions: 0, hasAction: false, dismissed: false };
  return {
    sessions: Number(localStorage.getItem(SESSION_KEY) || 0),
    hasAction: localStorage.getItem(ACTION_KEY) === '1',
    dismissed: localStorage.getItem(DISMISS_KEY) === '1',
  };
}

export function dismissPushPrompt() {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(DISMISS_KEY, '1');
}
