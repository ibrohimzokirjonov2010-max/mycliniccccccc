import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  browserNotificationApi,
  browserNotificationPermission,
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from './browserNotification.js';

test('missing Notification is unsupported and never throws', async () => {
  const g = {};
  assert.equal(browserNotificationApi(g), null);
  assert.equal(browserNotificationPermission(g), 'unsupported');
  assert.equal(await requestBrowserNotificationPermission(g), 'unsupported');
  assert.equal(showBrowserNotification('Salom', { body: 'test' }, g), false);
});

test('granted Notification can be requested and shown', async () => {
  const shown = [];
  function FakeNotification(title, options) {
    shown.push({ title, options });
  }
  FakeNotification.permission = 'granted';
  FakeNotification.requestPermission = async () => 'granted';
  const g = { Notification: FakeNotification };

  assert.equal(browserNotificationPermission(g), 'granted');
  assert.equal(await requestBrowserNotificationPermission(g), 'granted');
  assert.equal(showBrowserNotification('Qabul', { body: '20 daqiqa' }, g), true);
  assert.deepEqual(shown, [{ title: 'Qabul', options: { body: '20 daqiqa' } }]);
});

test('default permission does not construct a notification', () => {
  function FakeNotification() {
    throw new Error('should not construct');
  }
  FakeNotification.permission = 'default';
  assert.equal(showBrowserNotification('Qabul', {}, { Notification: FakeNotification }), false);
});

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, files);
    else if (/\.(js|jsx)$/.test(name) && !name.endsWith('.test.js')) files.push(path);
  }
  return files;
}

test('client source never reads the bare Notification identifier', () => {
  const offenders = [];
  const dangerous = /(?:^|[^\w$.?])Notification\s*(?:\.|\()|(?:^|[^\w$.])new\s+Notification\b|\bif\s*\(\s*Notification\b/;
  for (const file of walk(new URL('../', import.meta.url).pathname)) {
    if (file.endsWith('/browserNotification.js')) continue;
    const text = readFileSync(file, 'utf8');
    const lines = text.split('\n');
    lines.forEach((line, index) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('{/*')) return;
      if (/\btypeof\s+Notification\b/.test(line)) return;
      if (dangerous.test(line)) offenders.push(`${file}:${index + 1}:${trimmed}`);
    });
  }
  assert.deepEqual(offenders, []);
});

test('index.html installs storage boot before the module graph', () => {
  const html = readFileSync(fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8');
  const bootAt = html.indexOf('src="/storage-boot.js"');
  const moduleAt = html.indexOf('type="module"');
  assert.ok(bootAt >= 0, 'storage-boot.js must be in index.html');
  assert.ok(moduleAt > bootAt, 'storage boot must run before the app module');
  const boot = readFileSync(fileURLToPath(new URL('../../public/storage-boot.js', import.meta.url)), 'utf8');
  assert.match(boot, /localStorage/);
  assert.match(boot, /sessionStorage/);
});
