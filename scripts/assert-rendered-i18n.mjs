#!/usr/bin/env node
/**
 * Manual rendered-language check. Not an npm script and not part of CI,
 * because Playwright is not a project dependency.
 *
 * Run only when Playwright and Chrome are already available:
 *   node scripts/assert-rendered-i18n.mjs
 *
 * Mounts main mobile screens in Russian and English and fails if Uzbek UI
 * words remain in the rendered DOM. Source scanners cannot see t() output.
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = 5174;
const BASE = `http://127.0.0.1:${PORT}`;
const UZBEK = [
  'Xush kelibsiz',
  'Bugun navbatda',
  'Bosh sahifa',
  'BUGUNGI DAROMAD',
  "so'm",
  'Bemorlar',
  'Sozlamalar',
  'Uchrashuv',
  'Saqlash',
  'Yanvar',
  'Du',
];

const SCREENS = [
  ['dashboard', '/dev/i18n-mobile?screen=dashboard'],
  ['patients', '/dev/i18n-mobile?screen=patients'],
  ['calendar', '/dev/i18n-mobile?screen=calendar'],
  ['settings', '/dev/i18n-mobile?screen=settings'],
  ['profile', '/dev/i18n-mobile/patients/patient-i18n-preview?screen=profile'],
];

function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const res = await fetch(url);
        if (res.ok) return resolve();
      } catch {
        // Server is still starting.
      }
      if (Date.now() - start > timeoutMs) return reject(new Error(`server did not start: ${url}`));
      setTimeout(tick, 250);
    };
    tick();
  });
}

const server = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
  stdio: 'ignore',
});

const failures = [];
try {
  await waitForServer(BASE);
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/local/bin/google-chrome',
    headless: true,
  });
  for (const language of ['ru', 'en']) {
    for (const [name, path] of SCREENS) {
      const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
      await page.addInitScript((lang) => {
        localStorage.setItem('app_language', lang);
      }, language);
      await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      const text = await page.evaluate(() => document.body.innerText);
      const lang = await page.evaluate(() => document.documentElement.lang);
      if (lang !== language) failures.push(`${language} ${name}: html lang is ${lang}`);
      for (const word of UZBEK) {
        const re = word === 'Du'
          ? /(?:^|\s)Du(?:\s|$)/
          : new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        if (re.test(text)) failures.push(`${language} ${name}: rendered Uzbek "${word}"`);
      }
      await page.close();
    }
  }
  await browser.close();
} finally {
  server.kill('SIGTERM');
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('assert-rendered-i18n: ok');
