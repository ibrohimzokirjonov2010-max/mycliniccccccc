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
import { walkInServicesTotal } from '@/lib/walkInBilling';
import '@/index.css';

const catalog = [
  { id: 's1', name: 'Konsultatsiya', price: 100000 },
  { id: 's2', name: 'Rentgen', price: 80000 },
  { id: 's3', name: 'Plomba', price: 250000 },
];

function WalkInDemo() {
  const [selected, setSelected] = useState([]);
  const [paidRaw, setPaidRaw] = useState('');
  const [touched, setTouched] = useState(false);
  const [method, setMethod] = useState('Cash');
  const total = walkInServicesTotal(selected);
  React.useEffect(() => {
    if (!touched) setPaidRaw(total > 0 ? String(total) : '');
  }, [total, touched]);
  return (
    <div className="p-4 max-w-xl mx-auto">
      <WalkInIntakeSections
        services={catalog}
        selected={selected}
        onAdd={(service) => setSelected((prev) => prev.some((row) => row.id === service.id) ? prev : [...prev, service])}
        onRemove={(id) => setSelected((prev) => prev.filter((row) => row.id !== id))}
        paidRaw={paidRaw}
        onPaidRawChange={(value) => { setTouched(true); setPaidRaw(value); }}
        method={method}
        onMethodChange={setMethod}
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
          <NewPatientFlow open isWalkIn={mode === 'walkin'} onClose={() => {}} />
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

async function exerciseDemo(page) {
  await page.goto('http://127.0.0.1:5199/scripts/.walkin-e2e/index.html', { waitUntil: 'networkidle' });
  await page.getByTestId('walkin-service-search').fill('kons');
  await page.getByTestId('walkin-service-option').filter({ hasText: 'Konsultatsiya' }).click();
  await page.getByTestId('walkin-service-search').fill('rent');
  await page.getByTestId('walkin-service-option').filter({ hasText: 'Rentgen' }).click();
  const chips = page.getByTestId('walkin-service-chip');
  if (await chips.count() !== 2) throw new Error('expected two selected service chips');
  const paid = page.getByTestId('walkin-paid-amount');
  await paid.waitFor();
  await page.waitForFunction(() => document.querySelector('[data-testid="walkin-paid-amount"]')?.value === '180000');
  await paid.fill('50000');
  const summary = await page.getByTestId('walkin-pay-summary').innerText();
  if (!summary.includes('130')) throw new Error('remaining debt should update after a partial payment: ' + summary);
  await paid.fill('999999');
  if (!(await page.getByTestId('walkin-paid-error').count())) throw new Error('overpay should show a validation error');
  await paid.fill('abc');
  if (!(await page.getByTestId('walkin-paid-error').count())) throw new Error('non-numeric pay should show a validation error');
  await page.getByTestId('walkin-service-remove').first().click();
  if (await chips.count() !== 1) throw new Error('chip remove failed');
}

async function exerciseFlow(page, mode) {
  await page.addInitScript(() => {
    const clinic = 'default_clinic';
    localStorage.setItem('current_clinic_id', clinic);
    localStorage.setItem('clinic_id', clinic);
    localStorage.setItem(`mock_db_${clinic}_Service`, JSON.stringify([
      { id: 's1', name: 'Konsultatsiya', price: 100000, is_active: true, clinic_id: clinic },
      { id: 's2', name: 'Rentgen', price: 80000, is_active: true, clinic_id: clinic },
    ]));
    localStorage.setItem(`mock_db_${clinic}_User`, JSON.stringify([
      { id: 'doc-1', name: 'Test Doctor', full_name: 'Test Doctor', role: 'doctor', clinic_id: clinic },
    ]));
  });
  await page.goto(`http://127.0.0.1:5199/scripts/.walkin-e2e/index.html?flow=${mode}`, { waitUntil: 'networkidle' });
  await page.getByRole('dialog').waitFor({ timeout: 15000 });
  const walkIn = await page.getByTestId('walkin-intake').count();
  if (mode === 'walkin' && walkIn < 1) throw new Error('TEZKOR flow should show walk-in sections');
  if (mode === 'full' && walkIn !== 0) throw new Error('Patients page flow should stay free of walk-in sections');
  if (mode === 'walkin') {
    const search = page.getByTestId('walkin-service-search');
    await search.scrollIntoViewIfNeeded();
    await search.fill('kons');
    const option = page.getByTestId('walkin-service-option').filter({ hasText: 'Konsultatsiya' });
    await option.waitFor({ timeout: 8000 });
    await option.click();
    await search.fill('rent');
    await page.getByTestId('walkin-service-option').filter({ hasText: 'Rentgen' }).click();
    if (!(await page.getByTestId('walkin-payment').count())) throw new Error('payment section should appear after selecting a service');
    await page.waitForFunction(() => document.querySelector('[data-testid="walkin-paid-amount"]')?.value === '180000');
    await saveWalkInPatient(page);
  }
}

async function saveWalkInPatient(page) {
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
  await page.getByTestId('walkin-paid-amount').fill('50000');
  const save = page.getByRole('button', { name: /Saqlash|Keyingi bosqich/ }).last();
  await save.click();
  await save.click({ trial: true }).catch(() => {});
  await page.getByText('Karimov Ali').first().waitFor({ timeout: 12000 });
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
  if (!debt || Number(debt.amount) !== 180000) throw new Error('walk-in save should write a Debt row for the service total');
  if (!income || Number(income.amount) !== 50000) throw new Error('walk-in save should write an Income row for the paid amount');
  if (Number(ledger.patient.total_debt) !== 130000) throw new Error(`stored debt drifted: ${ledger.patient.total_debt}`);
  if (Number(ledger.patient.total_paid) !== 50000) throw new Error(`stored paid drifted: ${ledger.patient.total_paid}`);
  if (!ledger.plans.some((row) => row.patient_id === ledger.patient.id && Number(row.total_price) === 180000)) {
    throw new Error('walk-in save should create a treatment plan for the selected services');
  }
}

async function runViewport(browser, viewport, label) {
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(15000);
  await exerciseDemo(page);
  await exerciseFlow(page, 'walkin');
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
