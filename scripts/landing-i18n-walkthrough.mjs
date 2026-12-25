#!/usr/bin/env node
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.LANDING_BASE || 'http://127.0.0.1:3000';
const OUT = '/opt/cursor/artifacts/i18n-ru-en';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
});

for (const language of ['ru', 'en']) {
  for (const viewport of [
    { label: 'iphone', width: 375, height: 812 },
    { label: 'desktop', width: 1280, height: 800 },
  ]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    await page.addInitScript((lang) => localStorage.setItem('app_language', lang), language);
    for (const path of ['/', '/tariflar', '/maxfiylik', '/shartlar', '/royxatdan-otish']) {
      await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(800);
      const slug = path === '/' ? 'home' : path.slice(1).replaceAll('/', '-');
      await page.screenshot({ path: `${OUT}/landing-${language}-${viewport.label}-${slug}.png`, fullPage: true });
    }
    await context.close();
  }
}

await browser.close();
console.log('landing screenshots saved');
