import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { claimChunkReload } from './chunkReload.js';
import {
  HIDDEN_IDLE_MS,
  RELOAD_LOOP_GUARD_MS,
  UPDATE_READY_ACTION,
  UPDATE_READY_TITLE,
  adjustExplicitDirty,
  adjustUpdateBlock,
  enabledReloadPaths,
  explicitDirtyCount,
  hasDirtyForm,
  hasOpenDialog,
  hasSingleReloadPath,
  markFieldDirty,
  resetUpdateSafetyForTests,
  shouldReloadNow,
  updateBlockCount,
} from './swUpdatePolicy.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

function formNode({ unsaved = false, closedDialog = false } = {}) {
  const attrs = {};
  if (unsaved) attrs['data-unsaved'] = 'true';
  return {
    attrs,
    setAttribute(name, value) { this.attrs[name] = value; },
    getAttribute(name) { return this.attrs[name] ?? null; },
    closest(sel) {
      if (closedDialog && sel.includes('data-state="closed"')) return { closed: true };
      return null;
    },
  };
}

function fieldTarget({ inForm = true } = {}) {
  const form = formNode();
  const field = {
    closest(sel) {
      if (sel.includes('input')) return field;
      if (sel === 'form') return inForm ? form : null;
      return null;
    },
  };
  return { field, form };
}

test('shouldReloadNow waits while a dialog is open, a form is dirty, or a block is held', () => {
  assert.equal(shouldReloadNow({ modalOpen: true, idle: true }), false);
  assert.equal(shouldReloadNow({ formDirty: true, idle: true }), false);
  assert.equal(shouldReloadNow({ blocking: 1, routeChanged: true }), false);
  assert.equal(shouldReloadNow({ modalOpen: true, hiddenMs: HIDDEN_IDLE_MS }), false);
  assert.equal(shouldReloadNow({ formDirty: true, hiddenMs: HIDDEN_IDLE_MS + 1 }), false);
  assert.equal(shouldReloadNow({ modalOpen: true, userRequested: true }), false);
  assert.equal(shouldReloadNow({ formDirty: true, becameSafe: true }), false);
});

test('shouldReloadNow applies on an idle safe page and refuses a busy one', () => {
  assert.equal(shouldReloadNow({ idle: true }), true);
  assert.equal(shouldReloadNow({ routeChanged: true }), true);
  assert.equal(shouldReloadNow({ becameSafe: true }), true);
  assert.equal(shouldReloadNow({ hiddenMs: HIDDEN_IDLE_MS }), true);
  assert.equal(shouldReloadNow({ hiddenMs: HIDDEN_IDLE_MS - 1 }), false);
  assert.equal(shouldReloadNow({}), false);
  assert.equal(shouldReloadNow({ idle: true, updateReady: false }), false);
  assert.equal(shouldReloadNow({ userRequested: true }), true);
});

test('a single controllerchange path reloads, and a second reload inside 15s is refused', () => {
  assert.deepEqual(enabledReloadPaths(), ['controllerchange']);
  assert.equal(hasSingleReloadPath(), true);
  assert.equal(hasSingleReloadPath({ controllerchange: true, clientNavigate: true }), false);
  assert.equal(hasSingleReloadPath({ controllerchange: false, clientNavigate: false }), false);

  const now = 50_000;
  assert.equal(shouldReloadNow({
    idle: true,
    lastReloadAt: now - RELOAD_LOOP_GUARD_MS + 1,
    now,
  }), false);
  assert.equal(shouldReloadNow({
    userRequested: true,
    lastReloadAt: now - 1_000,
    now,
  }), false);
  assert.equal(shouldReloadNow({
    idle: true,
    lastReloadAt: now - RELOAD_LOOP_GUARD_MS,
    now,
  }), true);
  assert.equal(shouldReloadNow({ idle: true, lastReloadAt: 0, now }), true);
});

test('the worker does not navigate clients and the page reloads in one place', () => {
  const sw = fs.readFileSync(path.join(root, 'public/sw-activate-reload.js'), 'utf8');
  const page = fs.readFileSync(path.join(root, 'src/lib/swUpdate.js'), 'utf8');
  const notice = fs.readFileSync(path.join(root, 'src/components/pwa/AppUpdateNotice.jsx'), 'utf8');

  assert.equal(sw.includes('client.navigate'), false);
  assert.equal(sw.includes('clients.claim'), true);
  assert.match(sw, /caches\.open\('sw-reload-guard'\)/);
  assert.match(sw, /cache\.delete/);
  assert.match(sw, /SW_RELOAD_TOKEN/);
  assert.equal(page.includes('controllerchange'), true);
  assert.equal((page.match(/location\.reload\(/g) || []).length, 1);
  assert.match(notice, /toast\(UPDATE_READY_TITLE/);
  assert.match(notice, /label: UPDATE_READY_ACTION/);
  assert.equal(UPDATE_READY_TITLE, 'Yangi versiya tayyor');
  assert.equal(UPDATE_READY_ACTION, 'Yangilash');
  assert.match(fs.readFileSync(new URL('./swUpdatePolicy.js', import.meta.url), 'utf8'), /remaining\.api\.updateReady/);
});

test('chunk reload stays once per build and does not share the app-update loop', () => {
  const storage = memoryStorage();
  assert.equal(claimChunkReload(storage, 'build-a'), true);
  assert.equal(claimChunkReload(storage, 'build-a'), false);
  assert.equal(shouldReloadNow({ idle: true, lastReloadAt: 0, now: 1_000 }), true);
  assert.equal(shouldReloadNow({ idle: true, lastReloadAt: 1_000, now: 2_000 }), false);
  assert.equal(claimChunkReload(storage, 'build-b'), true);
});

test('open dialogs and dirty forms are read from the page, and the counters block too', () => {
  resetUpdateSafetyForTests();
  const open = { querySelector: (sel) => (sel.includes('data-state="open"') ? { open: true } : null) };
  const closed = { querySelector: () => null };
  assert.equal(hasOpenDialog(open), true);
  assert.equal(hasOpenDialog(closed), false);
  assert.equal(hasOpenDialog(null), false);

  const dirty = formNode({ unsaved: true });
  const stale = formNode({ unsaved: true, closedDialog: true });
  const doc = {
    querySelectorAll: (sel) => (sel === '[data-unsaved="true"]' ? [dirty, stale] : []),
  };
  assert.equal(hasDirtyForm(doc), true);
  assert.equal(hasDirtyForm({ querySelectorAll: () => [stale] }), false);

  const { field, form } = fieldTarget();
  assert.equal(markFieldDirty(field), true);
  assert.equal(form.getAttribute('data-unsaved'), 'true');
  assert.equal(markFieldDirty(fieldTarget({ inForm: false }).field), false);
  assert.equal(markFieldDirty(null), false);

  assert.equal(adjustExplicitDirty(1), 1);
  assert.equal(explicitDirtyCount(), 1);
  assert.equal(shouldReloadNow({ idle: true, formDirty: explicitDirtyCount() > 0 }), false);
  assert.equal(adjustExplicitDirty(-1), 0);
  assert.equal(adjustUpdateBlock(1), 1);
  assert.equal(updateBlockCount(), 1);
  assert.equal(shouldReloadNow({ routeChanged: true, blocking: updateBlockCount() }), false);
  assert.equal(adjustUpdateBlock(-1), 0);
  assert.equal(shouldReloadNow({
    becameSafe: true,
    formDirty: explicitDirtyCount() > 0,
    blocking: updateBlockCount(),
  }), true);
  resetUpdateSafetyForTests();
});
