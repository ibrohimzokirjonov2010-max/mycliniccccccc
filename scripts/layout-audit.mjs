/**
 * Renders each clinic route with a mocked session and mocked API.
 * No clinic login. Writes screenshots and a page × width pass/fail table.
 *
 *   node scripts/layout-audit.mjs --base http://127.0.0.1:4173 --label after --out /opt/cursor/artifacts/layout-after
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, token, index, all) => {
  if (token.startsWith('--')) pairs.push([token.slice(2), all[index + 1]]);
  return pairs;
}, []));

const base = args.base || 'http://127.0.0.1:4173';
const label = args.label || 'audit';
const outDir = args.out || `/opt/cursor/artifacts/layout-${label}`;
const widths = [360, 390, 430, 1440];
const routes = [
  '/',
  '/patients',
  '/patients/patient-audit',
  '/appointments',
  '/payments',
  '/debts',
  '/expenses',
  '/payroll',
  '/leads',
  '/staff',
  '/services',
  '/reports',
  '/technicians',
  '/inventory',
  '/treatment-plans',
  '/recall',
  '/no-show',
  '/treatment-tracking',
  '/implants',
  '/cases',
  '/marketing',
  '/settings',
];

function b64url(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

const token = [
  b64url({ alg: 'none', typ: 'JWT' }),
  b64url({
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
    app_metadata: { crm_user_id: 'user-audit', crm_role: 'admin', clinic_id: 'clinic-audit' },
  }),
  'audit',
].join('.');

const session = {
  access_token: token,
  refresh_token: 'audit-refresh',
  token_type: 'bearer',
  expires_in: 60 * 60 * 24 * 30,
  expires_at: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
  user: { id: 'user-audit' },
};

const row = (extra) => ({
  id: 'patient-audit',
  clinic_id: 'clinic-audit',
  full_name: 'Test Bemor',
  name: 'Test Bemor',
  patient_name: 'Test Bemor',
  phone: '+998901112233',
  status: 'Active',
  total_debt: 30000,
  total_paid: 120000,
  amount: 50000,
  type: 'Income',
  date: '2026-12-08',
  created_date: '2026-12-08T08:00:00+05:00',
  role: 'doctor',
  plan: 'premium',
  ...extra,
});

function fixtureFor(url) {
  if (url.includes('/auth/v1/')) return session;
  if (url.includes('/rpc/')) return {};
  const path = new URL(url).pathname;
  const table = path.split('/').filter(Boolean).pop() || '';
  if (table === 'clinics') return [{ id: 'clinic-audit', name: 'Audit klinika', plan: 'premium' }];
  if (table === 'users') return [row({ id: 'user-audit', full_name: 'Audit Admin', role: 'admin', username: 'audit' })];
  if (url.includes('id=eq.')) return row();
  return [row()];
}

mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const results = [];

for (const width of widths) {
  const context = await browser.newContext({ viewport: { width, height: 800 } });
  await context.addInitScript(({ sessionJson, user }) => {
    const sessionValue = JSON.stringify(sessionJson);
    localStorage.setItem('myclinic-crm-auth', sessionValue);
    localStorage.setItem('crm_remember', '1');
    localStorage.setItem('is_authenticated', 'true');
    localStorage.setItem('user_data', JSON.stringify(user));
    localStorage.setItem('user_id', user.id);
    localStorage.setItem('user_role', user.role);
    localStorage.setItem('user_name', user.name);
    localStorage.setItem('clinic_id', user.clinic_id);
    localStorage.setItem('current_clinic_id', user.clinic_id);
    localStorage.setItem('clinic_plan', 'premium');
    localStorage.setItem('clinic_settings', JSON.stringify({ plan: 'premium' }));
  }, {
    sessionJson: session,
    user: { id: 'user-audit', role: 'admin', clinic_id: 'clinic-audit', name: 'Audit Admin', username: 'audit' },
  });
  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    const accept = route.request().headers().accept || '';
    const body = fixtureFor(url);
    const payload = accept.includes('application/vnd.pgrst.object') || url.includes('id=eq.') ? body[0] || body : body;
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(payload),
    });
  });
  const page = await context.newPage();
  for (const routePath of routes) {
    const slug = `${routePath === '/' ? 'home' : routePath.replace(/^\//, '').replace(/\//g, '-')}-${width}`;
    let pass = false;
    let detail = '';
    try {
      await page.goto(`${base}${routePath}`, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForSelector('body', { timeout: 10000 });
      await page.waitForTimeout(600);
      const measured = await page.evaluate(() => {
        if (!document.body) return { scroll: 0, inner: window.innerWidth, titleUnder: false, offenders: ['no-body'] };
        const header = document.querySelector('[data-testid="mobile-app-header"]');
        const title = document.querySelector('main h1, h1');
        const overlaps = (a, b) => a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const offenders = [];
        const width = window.innerWidth;
        for (const el of document.body.querySelectorAll('*')) {
          const box = el.getBoundingClientRect();
          if (box.width < 2 || box.height < 2) continue;
          if (box.right > width + 1 && box.left < width) {
            offenders.push(`${el.tagName}.${String(el.className).slice(0, 80)}`);
            if (offenders.length >= 3) break;
          }
        }
        return {
          scroll: document.documentElement.scrollWidth,
          inner: window.innerWidth,
          titleUnder: overlaps(header && header.getBoundingClientRect(), title && title.getBoundingClientRect()),
          offenders,
        };
      });
      pass = measured.scroll <= measured.inner && !measured.titleUnder && measured.offenders.length === 0;
      detail = `scroll ${measured.scroll}/${measured.inner}${measured.titleUnder ? ' title-under-header' : ''}${measured.offenders.length ? ` edge ${measured.offenders.join(' | ')}` : ''}`;
      await page.screenshot({ path: `${outDir}/${label}-${slug}.png`, fullPage: false });
    } catch (error) {
      detail = String(error.message || error).slice(0, 180);
    }
    results.push({ route: routePath, width, pass, detail });
    console.log(`${pass ? 'PASS' : 'FAIL'}\t${width}\t${routePath}\t${detail}`);
  }
  await context.close();
}

await browser.close();
const lines = ['route\twidth\tresult\tdetail', ...results.map((row) => `${row.route}\t${row.width}\t${row.pass ? 'pass' : 'fail'}\t${row.detail}`)];
writeFileSync(`${outDir}/table.tsv`, `${lines.join('\n')}\n`);
const failed = results.filter((row) => !row.pass).length;
console.log(`wrote ${outDir}/table.tsv failures ${failed}/${results.length}`);
process.exit(failed ? 2 : 0);
