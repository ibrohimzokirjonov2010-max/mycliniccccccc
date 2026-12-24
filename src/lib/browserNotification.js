/**
 * iOS Safari tabs and in-app browsers do not expose the Notification global.
 * A bare `Notification` identifier throws ReferenceError and React unmounts #root.
 * Read the API from globalThis so a missing interface is a no-op.
 */

export function browserNotificationApi(globalObj = globalThis) {
  try {
    const api = globalObj?.Notification;
    if (typeof api !== 'function' && typeof api !== 'object') return null;
    return api;
  } catch {
    return null;
  }
}

export function browserNotificationPermission(globalObj = globalThis) {
  const api = browserNotificationApi(globalObj);
  if (!api) return 'unsupported';
  try {
    return String(api.permission || 'default');
  } catch {
    return 'unsupported';
  }
}

export function requestBrowserNotificationPermission(globalObj = globalThis) {
  const api = browserNotificationApi(globalObj);
  if (!api || typeof api.requestPermission !== 'function') {
    return Promise.resolve('unsupported');
  }
  try {
    return Promise.resolve(api.requestPermission());
  } catch {
    return Promise.resolve('unsupported');
  }
}

export function showBrowserNotification(title, options, globalObj = globalThis) {
  const api = browserNotificationApi(globalObj);
  if (!api || browserNotificationPermission(globalObj) !== 'granted') return false;
  try {
    new api(title, options);
    return true;
  } catch {
    return false;
  }
}
