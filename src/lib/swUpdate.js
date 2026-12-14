/**
 * Pick up a new service worker without wiping an open dialog or a dirty form.
 * This module is the only reload path. The worker must not navigate clients.
 */
import {
  HIDDEN_IDLE_MS,
  RELOAD_GUARD_KEY,
  explicitDirtyCount,
  hasDirtyForm,
  hasOpenDialog,
  markFieldDirty,
  shouldReloadNow,
  subscribeUpdateSafety,
  updateBlockCount,
} from '@/lib/swUpdatePolicy';

export {
  UPDATE_READY_ACTION,
  UPDATE_READY_TITLE,
} from '@/lib/swUpdatePolicy';

let pending = false;
let reloading = false;
let wasBlocked = false;
const readyListeners = new Set();

export function isAppUpdatePending() {
  return pending;
}

export function subscribeAppUpdate(listener) {
  readyListeners.add(listener);
  return () => readyListeners.delete(listener);
}

function readGuard() {
  try {
    return Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || 0);
  } catch {
    return 0;
  }
}

function writeGuard(now) {
  try {
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(now));
  } catch {
    /* private mode */
  }
}

function safetySnapshot(now = Date.now()) {
  const root = typeof document !== 'undefined' ? document : null;
  return {
    modalOpen: hasOpenDialog(root),
    formDirty: hasDirtyForm(root) || explicitDirtyCount() > 0,
    blocking: updateBlockCount(),
    lastReloadAt: readGuard(),
    now,
    updateReady: pending,
  };
}

function pageIsBlocked() {
  const snap = safetySnapshot();
  return snap.modalOpen || snap.formDirty || snap.blocking > 0;
}

/**
 * Apply a waiting update when the reason is allowed.
 * Returns true only when a reload was started.
 */
export function maybeApplyAppUpdate(reason = {}) {
  if (!pending && !reason.userRequested) return false;
  const snap = safetySnapshot();
  const allowed = shouldReloadNow({
    ...snap,
    hiddenMs: 0,
    routeChanged: false,
    becameSafe: false,
    userRequested: false,
    idle: false,
    ...reason,
    modalOpen: snap.modalOpen,
    formDirty: snap.formDirty,
    blocking: snap.blocking,
    lastReloadAt: snap.lastReloadAt,
    now: snap.now,
    updateReady: pending,
  });
  if (!allowed) return false;
  return reloadOnce(snap.now);
}

function reloadOnce(now) {
  if (reloading) return false;
  reloading = true;
  pending = false;
  writeGuard(now);
  window.location.reload();
  return true;
}

/** Yangilash button. Still waits if a dialog is open or a form is dirty. */
export function applyAppUpdate() {
  if (!pending) return false;
  return maybeApplyAppUpdate({ userRequested: true });
}

export function noteRouteChanged() {
  return maybeApplyAppUpdate({ routeChanged: true });
}

function onSafetyChanged() {
  const blocked = pageIsBlocked();
  if (pending && wasBlocked && !blocked) {
    maybeApplyAppUpdate({ becameSafe: true });
  }
  wasBlocked = pageIsBlocked();
}

function markPending() {
  wasBlocked = pageIsBlocked();
  if (pending) return;
  pending = true;
  readyListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      /* toast failures must not reload */
    }
  });
}

function installDirtyTracking(doc) {
  if (!doc?.addEventListener || doc.__crmDirtyTracking) return;
  doc.__crmDirtyTracking = true;
  const onEdit = (event) => {
    if (!markFieldDirty(event.target)) return;
    onSafetyChanged();
  };
  doc.addEventListener('input', onEdit, true);
  doc.addEventListener('change', onEdit, true);
}

function watchSafety(doc) {
  if (!doc?.body || typeof MutationObserver !== 'function') return;
  const observer = new MutationObserver(() => onSafetyChanged());
  observer.observe(doc.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['data-state', 'data-unsaved'],
  });
}

export function listenForAppUpdates() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (window.__crmSwUpdateListening) return;
  window.__crmSwUpdateListening = true;

  installDirtyTracking(document);
  watchSafety(document);
  subscribeUpdateSafety(onSafetyChanged);
  wasBlocked = pageIsBlocked();

  let hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    markPending();
  });

  const check = () => {
    navigator.serviceWorker.getRegistration()
      .then((registration) => registration?.update())
      .catch(() => {});
  };

  window.addEventListener('load', check);

  let hiddenTimer = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      window.clearTimeout(hiddenTimer);
      hiddenTimer = 0;
      check();
      return;
    }
    window.clearTimeout(hiddenTimer);
    hiddenTimer = window.setTimeout(() => {
      if (document.visibilityState === 'hidden') {
        maybeApplyAppUpdate({ hiddenMs: HIDDEN_IDLE_MS });
      }
    }, HIDDEN_IDLE_MS);
  });

  window.setInterval(check, 60 * 1000);
}
