/**
 * When a production deploy may reload an open tab.
 * The page controllerchange listener is the only reload path.
 * The service worker records the build and cleans its guard cache;
 * it must not navigate clients (that was the second reload).
 */

import { translate } from './appTranslate.js';

export const UPDATE_READY_TITLE = translate('remaining.api.updateReady');
export const UPDATE_READY_ACTION = translate('remaining.api.updateAction');

/** Tab stays in the background at least this long before an idle reload. */
export const HIDDEN_IDLE_MS = 30_000;

/** Second reload inside this window is a loop, not a new deploy. */
export const RELOAD_LOOP_GUARD_MS = 15_000;
export const RELOAD_GUARD_KEY = 'sw-update-reload-at';

export const OPEN_DIALOG_SELECTOR = [
  '[role="dialog"][data-state="open"]',
  '[role="alertdialog"][data-state="open"]',
].join(', ');

const CLOSED_DIALOG_SELECTOR = [
  '[role="dialog"][data-state="closed"]',
  '[role="alertdialog"][data-state="closed"]',
].join(', ');

const FIELD_SELECTOR = 'input, textarea, select, [contenteditable="true"]';

/** Only this mechanism reloads the page. `clientNavigate` stays off. */
export const RELOAD_MECHANISMS = Object.freeze({
  controllerchange: true,
  clientNavigate: false,
});

export function enabledReloadPaths(mechanisms = RELOAD_MECHANISMS) {
  return Object.entries(mechanisms)
    .filter(([, on]) => on)
    .map(([name]) => name);
}

export function hasSingleReloadPath(mechanisms = RELOAD_MECHANISMS) {
  const paths = enabledReloadPaths(mechanisms);
  return paths.length === 1 && paths[0] === 'controllerchange';
}

export function hasOpenDialog(root) {
  if (!root || typeof root.querySelector !== 'function') return false;
  try {
    return Boolean(root.querySelector(OPEN_DIALOG_SELECTOR));
  } catch {
    return false;
  }
}

function isInsideClosedDialog(node) {
  if (!node || typeof node.closest !== 'function') return false;
  try {
    return Boolean(node.closest(CLOSED_DIALOG_SELECTOR));
  } catch {
    return false;
  }
}

/** A form the user has edited, ignoring fields inside a dialog that already closed. */
export function hasDirtyForm(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return false;
  let nodes = [];
  try {
    nodes = Array.from(root.querySelectorAll('[data-unsaved="true"]'));
  } catch {
    return false;
  }
  return nodes.some((node) => !isInsideClosedDialog(node));
}

/**
 * Mark the surrounding form when the user edits a field.
 * Inputs outside a form (search boxes, filters) are ignored.
 * Returns true when a form was marked.
 */
export function markFieldDirty(target) {
  if (!target || typeof target.closest !== 'function') return false;
  const field = target.closest(FIELD_SELECTOR);
  if (!field || typeof field.closest !== 'function') return false;
  const form = field.closest('form');
  if (!form || typeof form.setAttribute !== 'function') return false;
  form.setAttribute('data-unsaved', 'true');
  return true;
}

let explicitDirty = 0;
let blocking = 0;
const safetyListeners = new Set();

export function explicitDirtyCount() {
  return explicitDirty;
}

export function updateBlockCount() {
  return blocking;
}

export function adjustExplicitDirty(delta) {
  explicitDirty = Math.max(0, explicitDirty + delta);
  emitSafety();
  return explicitDirty;
}

export function adjustUpdateBlock(delta) {
  blocking = Math.max(0, blocking + delta);
  emitSafety();
  return blocking;
}

export function subscribeUpdateSafety(listener) {
  safetyListeners.add(listener);
  return () => safetyListeners.delete(listener);
}

function emitSafety() {
  safetyListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      /* a listener must not break the others */
    }
  });
}

export function resetUpdateSafetyForTests() {
  explicitDirty = 0;
  blocking = 0;
  safetyListeners.clear();
}

export function isUpdateBlocked({ modalOpen = false, formDirty = false, blocking: blocks = 0 } = {}) {
  return Boolean(modalOpen || formDirty || blocks > 0);
}

export function reloadBlockedByLoop(lastReloadAt, now, guardMs = RELOAD_LOOP_GUARD_MS) {
  const last = Number(lastReloadAt) || 0;
  if (!last) return false;
  return (Number(now) || 0) - last < guardMs;
}

/**
 * Auto-reload only when an update is waiting, the page is safe, and it is idle.
 * Safe means no open dialog, no dirty form, and no blocking counter.
 * Idle means a route change, the tab hidden for 30s, the page just became safe,
 * or the caller already decided the page is idle.
 * Yangilash (`userRequested`) skips the idle wait and still refuses a blocked page.
 * A reload inside the loop window is always refused.
 */
export function shouldReloadNow(state = {}) {
  const {
    modalOpen = false,
    formDirty = false,
    blocking: blocks = 0,
    idle = false,
    hiddenMs = 0,
    routeChanged = false,
    becameSafe = false,
    userRequested = false,
    lastReloadAt = 0,
    now = 0,
    updateReady = true,
  } = state;

  if (!updateReady) return false;
  if (reloadBlockedByLoop(lastReloadAt, now)) return false;
  if (isUpdateBlocked({ modalOpen, formDirty, blocking: blocks })) return false;
  if (userRequested) return true;
  if (idle || routeChanged || becameSafe) return true;
  if (hiddenMs >= HIDDEN_IDLE_MS) return true;
  return false;
}
