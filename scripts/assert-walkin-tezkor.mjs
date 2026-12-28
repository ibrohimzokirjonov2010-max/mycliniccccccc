import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const harnessDir = join(root, 'scripts/.walkin-e2e');

function writeHarness() {
  mkdirSync(harnessDir, { recursive: true });
  writeFileSync(join(harnessDir, 'index.html'), `<!doctype html>
<html>
  <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /></head>
  <body>
    <div id="root"></div>
    <script type="module" src="/scripts/.walkin-e2e/main.jsx"></script>
  </body>
</html>`);
  writeFileSync(join(harnessDir, 'main.jsx'), `import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '@/i18n/LanguageContext';
import { AuthProvider } from '@/lib/AuthContext';
import WalkInIntakeSections from '@/components/patients/WalkInIntakeSections';
import NewPatientFlow from '@/components/patients/NewPatientFlow';
import { formatWalkInAmountDisplay } from '@/lib/walkInBilling';
import '@/index.css';

const catalog = [
  { id: 's1', name: 'Konsultatsiya', price: 100000 },
  { id: 's2', name: 'Rentgen', price: 80000 },
  { id: 's3', name: 'Plomba', price: 250000 },
  { id: 's4', name: 'Anesteziya', price: 100000 },
];

function WalkInDemo() {
  const [serviceName, setServiceName] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [method, setMethod] = useState('Cash');
  return (
    <div className="p-4 max-w-xl mx-auto new-patient-dialog">
      <WalkInIntakeSections
        services={catalog}
        serviceName={serviceName}
        onServiceNameChange={setServiceName}
        amountRaw={amountRaw}
        onAmountRawChange={setAmountRaw}
        method={method}
        onMethodChange={setMethod}
        onPickService={(service, opts) => {
          setServiceName(service.name);
          if (!opts?.keepAmount) {
            const price = Number(service.price) || 0;
            setAmountRaw(price > 0 ? formatWalkInAmountDisplay(price) : '');
          }
        }}
      />
    </div>
  );
}

function Harness() {
  const mode = useMemo(() => new URLSearchParams(window.location.search).get('flow') || 'demo', []);
  if (mode === 'walkin' || mode === 'full') {
    return (
      <AuthProvider>
        <MemoryRouter>
          <NewPatientFlow open isWalkIn={mode === 'walkin'} onClose={() => { window.__walkInClosed = true; }} />
        </MemoryRouter>
      </AuthProvider>
    );
  }
  return <WalkInDemo />;
}

createRoot(document.getElementById('root')).render(
  <LanguageProvider>
    <Harness />
  </LanguageProvider>
);
`);
}

async function assertAmountFieldChrome(page) {
  const amount = page.getByTestId('walkin-paid-amount');
  const chrome = await amount.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      borderTopWidth: style.borderTopWidth,
      borderTopStyle: style.borderTopStyle,
      borderRadius: style.borderRadius,
      height: style.height,
    };
  });
  if (parseFloat(chrome.borderTopWidth) < 1 || chrome.borderTopStyle === 'none') {
    throw new Error(`SUMMA should have a visible input border, got ${JSON.stringify(chrome)}`);
  }
}

async function assertNoClip(page, testId) {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`${testId} has no box`);
  const viewport = page.viewportSize();
  if (box.x < -1 || box.y < -1) throw new Error(`${testId} starts outside the viewport`);
  if (box.x + box.width > viewport.width + 1) throw new Error(`${testId} overflows horizontally`);
  if (box.y + Math.min(box.height, 40) > viewport.height + 1) throw new Error(`${testId} overflows vertically`);
}

async function exerciseDemo(page) {
  await page.goto('http://localhost:5199/scripts/.walkin-e2e/index.html', { waitUntil: 'domcontentloaded' });
  await page.getByTestId('walkin-service-search').waitFor({ timeout: 20000 });
  const search = page.getByTestId('walkin-service-search');
  await search.fill('r');
  const rentgen = page.getByTestId('walkin-service-option').filter({ hasText: 'Rentgen' });
  await rentgen.waitFor();
  await assertNoClip(page, 'walkin-service-suggest');
  await rentgen.click();
  const amount = page.getByTestId('walkin-paid-amount');
  await page.waitForFunction(() => {
    const value = document.querySelector('[data-testid="walkin-paid-amount"]')?.value || '';
    return value.replace(/\s/g, '') === '80000';
  });
  if ((await amount.inputValue()) !== '80 000') throw new Error('catalog amount should show thousands separators');
  await assertAmountFieldChrome(page);
  await assertNoClip(page, 'walkin-paid-amount');
  await amount.fill('65000');
  await page.waitForFunction(() => document.querySelector('[data-testid="walkin-paid-amount"]')?.value === '65 000');
  if ((await amount.inputValue()) !== '65 000') throw new Error('typed amount should stay editable and grouped');
  await search.fill('Konsultatsiya maxsus');
  await page.getByTestId('walkin-service-suggest').waitFor();
  await search.blur();
  if ((await search.inputValue()) !== 'Konsultatsiya maxsus') throw new Error('custom service name should stay');
}

async function fillPatient(page) {
  const last = page.locator('[data-patient-last-name], input[placeholder="Familiya"]').first();
  const first = page.locator('[data-patient-first-name], input[placeholder="Ismi"]').first();
  await last.fill('Karimov');
  await first.fill('Ali');
  const phone = page.locator('[data-patient-phone], input[placeholder="+998 (__) ___-__-__"]').first();
  await phone.click();
  await phone.fill('901234567');
  if (await page.locator('[data-patient-gender]').count()) {
    await page.locator('[data-patient-gender] button').first().click();
  }
  await page.locator('[data-patient-doctor-field] button').first().click();
  await page.getByRole('option', { name: 'Test Doctor' }).click();
}

async function exerciseFlow(page, mode) {
  await page.addInitScript(() => {
    const clinic = 'default_clinic';
    localStorage.setItem('current_clinic_id', clinic);
    localStorage.setItem('clinic_id', clinic);
    localStorage.setItem(`mock_db_${clinic}_Service`, JSON.stringify([
      { id: 's1', name: 'Konsultatsiya', price: 100000, is_active: true, clinic_id: clinic },
      { id: 's2', name: 'Rentgen', price: 80000, is_active: true, clinic_id: clinic },
      { id: 's4', name: 'Anesteziya', price: 100000, is_active: true, clinic_id: clinic },
    ]));
    localStorage.setItem(`mock_db_${clinic}_User`, JSON.stringify([
      { id: 'doc-1', name: 'Test Doctor', full_name: 'Test Doctor', role: 'doctor', clinic_id: clinic },
    ]));
  });
  await page.goto(`http://localhost:5199/scripts/.walkin-e2e/index.html?flow=${mode}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('dialog').waitFor({ timeout: 15000 });
  const walkIn = await page.getByTestId('walkin-intake').count();
  const stepper = await page.locator('.wizard-stepper-full, .wizard-stepper-inline').count();
  if (mode === 'walkin' && walkIn < 1) throw new Error('TEZKOR flow should show walk-in sections');
  if (mode === 'walkin' && stepper !== 0) throw new Error('TEZKOR flow should hide the REJA/YAKUN stepper');
  if (mode === 'full' && walkIn !== 0) throw new Error('Patients page flow should stay free of walk-in sections');
  if (mode === 'full' && stepper < 1) throw new Error('Patients page flow should keep the wizard stepper');
  if (mode === 'walkin') {
    const search = page.getByTestId('walkin-service-search');
    await search.scrollIntoViewIfNeeded();
    await search.fill('anes');
    const option = page.getByTestId('walkin-service-option').filter({ hasText: 'Anesteziya' });
    await option.waitFor({ timeout: 8000 });
    await assertNoClip(page, 'walkin-service-suggest');
    await option.click();
    await page.waitForFunction(() => {
      const value = document.querySelector('[data-testid="walkin-paid-amount"]')?.value || '';
      return value === '100 000';
    });
    await assertAmountFieldChrome(page);
    await assertNoClip(page, 'walkin-paid-amount');
    await page.getByTestId('walkin-paid-amount').click();
    await page.getByTestId('walkin-paid-amount').fill('');
    await page.getByTestId('walkin-paid-amount').pressSequentially('100000');
    if ((await page.getByTestId('walkin-paid-amount').inputValue()) !== '100 000') {
      throw new Error('live typing should group SUMMA as 100 000');
    }
    await page.getByTestId('walkin-paid-amount').fill('90000');
    await page.waitForFunction(() => {
      const value = document.querySelector('[data-testid="walkin-paid-amount"]')?.value || '';
      return value.replace(/\s/g, '') === '90000';
    });
    if ((await page.getByTestId('walkin-paid-amount').inputValue()) !== '90 000') {
      throw new Error('edited amount should stay grouped as 90 000');
    }
    await fillPatient(page);
    const save = page.getByRole('button', { name: /Saqlash/ }).last();
    await save.click();
    await page.waitForFunction(() => window.__walkInClosed === true, null, { timeout: 12000 });
    const ledger = await page.evaluate(() => {
      const clinic = 'default_clinic';
      const patients = JSON.parse(localStorage.getItem(`mock_db_${clinic}_Patient`) || '[]');
      const payments = JSON.parse(localStorage.getItem(`mock_db_${clinic}_Payment`) || '[]');
      const plans = JSON.parse(localStorage.getItem(`mock_db_${clinic}_TreatmentPlan`) || '[]');
      const patient = patients.find((row) => String(row.last_name || '').includes('Karimov'));
      return { patient, payments, plans };
    });
    if (!ledger.patient?.id) throw new Error('walk-in save did not create a patient');
    const debt = ledger.payments.find((row) => row.type === 'Debt' && row.patient_id === ledger.patient.id);
    const income = ledger.payments.find((row) => row.type === 'Income' && row.patient_id === ledger.patient.id);
    if (!debt || Number(debt.amount) !== 90000) throw new Error('walk-in save should write a Debt row for the edited amount');
    if (!income || Number(income.amount) !== 90000) throw new Error('walk-in save should write a Cash Income row for the full amount');
    if (String(income.method || '') !== 'Cash') throw new Error('walk-in default payment method should be Cash');
    if (Number(ledger.patient.total_debt) !== 0) throw new Error(`stored debt drifted: ${ledger.patient.total_debt}`);
    if (Number(ledger.patient.total_paid) !== 90000) throw new Error(`stored paid drifted: ${ledger.patient.total_paid}`);
    const plan = ledger.plans.find((row) => row.patient_id === ledger.patient.id && Number(row.total_price) === 90000);
    if (!plan) throw new Error('walk-in save should create a treatment plan for the selected service');
    if (String(plan.status || '').toLowerCase() !== 'completed') throw new Error('walk-in plan should be completed');
  }
}

async function captureSummaShot(page, label) {
  const artifacts = '/opt/cursor/artifacts';
  mkdirSync(artifacts, { recursive: true });
  const intake = page.getByTestId('walkin-intake');
  await intake.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: `${artifacts}/walkin-summa-${label}.png`,
    fullPage: false,
  });
  await intake.screenshot({
    path: `${artifacts}/walkin-summa-${label}-fields.png`,
  });
}

async function runViewport(browser, viewport, label) {
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(15000);
  await exerciseDemo(page);
  await exerciseFlow(page, 'walkin');
  if (label === 'desktop') {
    await page.goto('http://localhost:5199/scripts/.walkin-e2e/index.html?flow=walkin', { waitUntil: 'domcontentloaded' });
    await page.getByRole('dialog').waitFor({ timeout: 15000 });
    const search = page.getByTestId('walkin-service-search');
    await search.scrollIntoViewIfNeeded();
    await search.fill('anes');
    const option = page.getByTestId('walkin-service-option').filter({ hasText: 'Anesteziya' });
    await option.waitFor({ timeout: 8000 });
    await option.click();
    await page.waitForFunction(() => document.querySelector('[data-testid="walkin-paid-amount"]')?.value === '100 000');
    await captureSummaShot(page, 'desktop');
  } else {
    await page.goto('http://localhost:5199/scripts/.walkin-e2e/index.html?flow=walkin', { waitUntil: 'domcontentloaded' });
    await page.getByRole('dialog').waitFor({ timeout: 15000 });
    const search = page.getByTestId('walkin-service-search');
    await search.scrollIntoViewIfNeeded();
    await search.fill('anes');
    const option = page.getByTestId('walkin-service-option').filter({ hasText: 'Anesteziya' });
    await option.waitFor({ timeout: 8000 });
    await option.click();
    await page.waitForFunction(() => document.querySelector('[data-testid="walkin-paid-amount"]')?.value === '100 000');
    await captureSummaShot(page, 'mobile-375');
  }
  await exerciseFlow(page, 'full');
  await page.close();
  console.log(`walk-in playwright ${label} ok`);
}

writeHarness();
const vite = await createServer({
  configFile: join(root, 'vite.config.js'),
  root,
  server: { port: 5199, host: '127.0.0.1', strictPort: true },
});
await vite.listen();
const browser = await chromium.launch({ headless: true });
try {
  await runViewport(browser, { width: 1280, height: 800 }, 'desktop');
  await runViewport(browser, { width: 375, height: 812 }, 'mobile-375');
} finally {
  await browser.close();
  await vite.close();
  rmSync(harnessDir, { recursive: true, force: true });
}
