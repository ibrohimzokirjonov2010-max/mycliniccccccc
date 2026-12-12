import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { displayBrandName, isLegacyBrandName, BRAND_TITLE } from './brand.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('legacy product names display as EvroDent and real clinic names stay', () => {
  assert.equal(BRAND_TITLE, 'EvroDent');
  for (const name of ['ShifoCRM', 'Shifo CRM', 'shifo', 'My Clinic', 'MyClinic', 'MyClinicDent', 'DentaCRM', 'Denta CRM', '']) {
    assert.equal(displayBrandName(name), 'EvroDent', name);
    if (name) assert.equal(isLegacyBrandName(name), true, name);
  }
  assert.equal(displayBrandName('Ibrohim Dent'), 'Ibrohim Dent');
  assert.equal(displayBrandName(''), 'EvroDent');
  assert.equal(displayBrandName('My Clinic'), 'EvroDent');
  assert.equal(displayBrandName('Smile Dental'), 'Smile Dental');
  assert.equal(isLegacyBrandName('Shifokor'), false);
  assert.equal(isLegacyBrandName('EvroDent'), false);
});

test('internal auth, storage, and mobile ids are unchanged', () => {
  const session = fs.readFileSync(path.join(root, 'api/_lib/crmSession.js'), 'utf8');
  assert.match(session, /auth\.myclinic\.app/);
  assert.match(session, /myclinic-crm:/);
  const web = fs.readFileSync(path.join(root, 'src/api/supabaseClient.js'), 'utf8');
  assert.match(web, /myclinic-crm-auth/);
  const mobileSession = fs.readFileSync(path.join(root, 'mobile/src/api/session.ts'), 'utf8');
  assert.match(mobileSession, /myclinic-crm-auth/);
  const app = fs.readFileSync(path.join(root, 'mobile/app.json'), 'utf8');
  assert.match(app, /"slug": "my-clinic"/);
  assert.match(app, /"scheme": "myclinic"/);
  assert.match(app, /"bundleIdentifier": "app\.myclinic\.crm"/);
  assert.match(app, /"package": "app\.myclinic\.crm"/);
  assert.match(app, /"name": "EvroDent"/);
  assert.match(app, /"CFBundleDisplayName": "EvroDent"/);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'base44-app');
  const landingPkg = JSON.parse(fs.readFileSync(path.join(root, 'landing/package.json'), 'utf8'));
  assert.equal(landingPkg.name, 'shifo-crm-landing');
});

test('clinic headers show the stored name; the product lockup stays on the sidebar', () => {
  const topbar = fs.readFileSync(path.join(root, 'src/components/layout/Topbar.jsx'), 'utf8');
  const mobile = fs.readFileSync(path.join(root, 'src/components/layout/MobileLayout.jsx'), 'utf8');
  const native = fs.readFileSync(path.join(root, 'src/components/layout/NativeMobileLayout.jsx'), 'utf8');
  const sidebar = fs.readFileSync(path.join(root, 'src/components/layout/Sidebar.jsx'), 'utf8');
  const logo = fs.readFileSync(path.join(root, 'src/components/ui/ShifoCrmLogo.jsx'), 'utf8');
  for (const source of [topbar, mobile, native]) {
    assert.match(source, /\{clinicName\}/);
    assert.doesNotMatch(source, /\{BRAND_TITLE\}/);
  }
  assert.match(sidebar, /ShifoCrmLogo/);
  assert.match(logo, /\/brand\/lockup-on-light\.svg/);
  assert.match(logo, /\/brand\/lockup-on-dark\.svg/);
  assert.match(logo, /\/brand\/mark-navy\.svg/);
  assert.match(logo, /\/brand\/mark-white\.svg/);
  assert.doesNotMatch(logo, /logo-full|logo-icon/);
});

const SCAN_ROOTS = ['src', 'api', 'landing', 'mobile'];
const SCAN_EXT = new Set(['.js', '.jsx', '.ts', '.tsx', '.json', '.html', '.md', '.css']);
const SKIP_FILES = new Set([
  'src/lib/brand.js',
  'src/lib/brand.test.js',
  'src/lib/clinicNameSave.test.js',
  'src/pages/LegalDocs.jsx',
  'src/pages/StorePublicPage.jsx',
  'landing/app/maxfiylik/page.tsx',
  'landing/app/shartlar/page.tsx',
]);
const ALLOW_LINE = [
  /auth\.myclinic\.app/,
  /myclinic\\+\.app/,
  /myclinic-crm/,
  /myclinic_/,
  /myclinic\./,
  /myclinic:/,
  /app\.myclinic\.crm/,
  /app\\\\\.myclinic\\\\\.crm/,
  /my-clinic/,
  /"scheme": "myclinic"/,
  /shifo-crm-landing/,
  /shifo-tariffs/,
  /shifo-landing/,
  /shifo-tenants/,
  /shifo-accounts/,
  /shifo-demo/,
  /shifo-dental/,
  /shifo\.uz/i,
  /shifocrm\.uz/i,
  /shifocrm_bot/i,
  /t\.me\/shifocrm/i,
  /@shifocrm/i,
  /ShifoCRM-App/,
  /ShifoCrmMediaDB/,
  /shifo:/i,
  /shifo_/i,
  /SHIFO-/,
  /Shifo\$\{/,
  /crmSession/,
  /mobile\/app\.json/,
];

function walk(dir, acc) {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.next' || ent.name === 'dist') continue;
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(abs, acc);
    else if (SCAN_EXT.has(path.extname(ent.name))) acc.push(abs);
  }
}

test('user-visible My Clinic and ShifoCRM brand strings do not return', () => {
  const hits = [];
  for (const relRoot of SCAN_ROOTS) {
    const files = [];
    walk(path.join(root, relRoot), files);
    for (const abs of files) {
      const rel = path.relative(root, abs);
      if (SKIP_FILES.has(rel)) continue;
      const isTest = /\.test\.(js|jsx|ts|tsx)$/.test(rel);
      const lines = fs.readFileSync(abs, 'utf8').split('\n');
      lines.forEach((line, index) => {
        if (ALLOW_LINE.some((re) => re.test(line))) return;
        const visible = line.replace(/MyClinicLogo\w*/g, '').replace(/ShifoCrmLogo\w*/g, '');
        const myClinic = /my\s*clinic/i.test(visible);
        const shifoCrm = /shifo\s*crm/i.test(visible);
        const bareShifo = !isTest && /\bshifo\b/i.test(visible);
        if (myClinic || shifoCrm || bareShifo) hits.push(`${rel}:${index + 1}: ${line.trim()}`);
      });
    }
  }
  assert.deepEqual(hits, []);
});

test('old My Clinic logo files are not referenced', () => {
  const banned = ['logo-full.png', 'logo-full-dark.png', 'logo-icon.png', 'logo-icon-dark.png', 'logo-icon-dark.svg'];
  const files = [];
  for (const relRoot of SCAN_ROOTS.concat(['index.html', 'public/manifest.json', 'vite.config.js'])) {
    const abs = path.join(root, relRoot);
    if (fs.statSync(abs).isDirectory()) walk(abs, files);
    else files.push(abs);
  }
  const hits = [];
  for (const abs of files) {
    const rel = path.relative(root, abs);
    if (rel === 'src/lib/brand.test.js') continue;
    const text = fs.readFileSync(abs, 'utf8');
    for (const name of banned) {
      if (text.includes(name)) hits.push(`${path.relative(root, abs)} -> ${name}`);
    }
  }
  assert.deepEqual(hits, []);
  for (const name of ['public/logo-full.png', 'public/logo-icon.png', 'mobile/assets/logo-icon.png', 'mobile/assets/logo-full.png']) {
    assert.equal(fs.existsSync(path.join(root, name)), false, name);
  }
});
