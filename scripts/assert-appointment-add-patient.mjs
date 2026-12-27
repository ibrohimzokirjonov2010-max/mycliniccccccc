/**
 * Local Playwright check: add a patient from the new-appointment sheet.
 * Uses mocked auth/API and the localStorage entity store. Does not write production data.
 *
 *   node scripts/assert-appointment-add-patient.mjs
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5175';
const CLINIC_ID = 'clinic-test';
const USER_ID = 'user-owner-1';
const DOCTOR_ID = 'user-doctor-1';
const ARTIFACTS = process.env.ARTIFACT_DIR || '/opt/cursor/artifacts';

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

function fakeJwt() {
  const header = b64url({ alg: 'none', typ: 'JWT' });
  const payload = b64url({
    exp: Math.floor(Date.now() / 1000) + 60 * 60,
    iat: Math.floor(Date.now() / 1000),
    sub: USER_ID,
    role: 'authenticated',
    app_metadata: {
      crm_user_id: USER_ID,
      crm_role: 'admin',
      clinic_id: CLINIC_ID,
    },
  });
  return `${header}.${payload}.sig`;
}

const access = fakeJwt();
const session = {
  access_token: access,
  refresh_token: 'refresh-test',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  expires_in: 3600,
  token_type: 'bearer',
  user: {
    id: USER_ID,
    app_metadata: { crm_user_id: USER_ID, crm_role: 'admin', clinic_id: CLINIC_ID },
    user_metadata: {},
    aud: 'authenticated',
    role: 'authenticated',
  },
};

const owner = {
  id: USER_ID,
  clinic_id: CLINIC_ID,
  username: 'owner',
  name: 'Clinic Owner',
  full_name: 'Clinic Owner',
  role: 'admin',
};

const doctor = {
  id: DOCTOR_ID,
  clinic_id: CLINIC_ID,
  username: 'doctor',
  name: 'Dr Test',
  full_name: 'Dr Test',
  role: 'doctor',
};

async function mockNetwork(page) {
  await page.route((url) => {
    try {
      const parsed = new URL(url);
      return parsed.hostname.endsWith('supabase.co') || parsed.pathname.startsWith('/api/');
    } catch {
      return false;
    }
  }, async (route) => {
    const url = route.request().url();
    if (url.includes('/auth/v1/')) {
      if (url.includes('/token') || url.includes('/user')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(url.includes('/user') ? session.user : session),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    }
    if (url.includes('/rest/v1/clinics')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'content-range': '0-0/1' },
        body: JSON.stringify({
          id: CLINIC_ID,
          name: 'Test Clinic',
          plan: 'premium',
          status: 'Active',
          expires_at: '2099-01-01',
          monthly_fee: 0,
          logo: null,
        }),
      });
    }
    if (url.includes('/rest/v1/')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'content-range': '*/0' },
        body: '[]',
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true }),
    });
  });
}

async function seed(page) {
  await page.addInitScript(({ session, owner, doctor, CLINIC_ID }) => {
    localStorage.setItem('myclinic-crm-auth', JSON.stringify(session));
    localStorage.setItem('crm_remember', '1');
    localStorage.setItem('is_authenticated', 'true');
    localStorage.setItem('user_id', owner.id);
    localStorage.setItem('user_name', owner.name);
    localStorage.setItem('user_role', owner.role);
    localStorage.setItem('clinic_id', CLINIC_ID);
    localStorage.setItem('current_clinic_id', CLINIC_ID);
    localStorage.setItem('clinic_plan', 'premium');
    localStorage.setItem('user_data', JSON.stringify(owner));
    localStorage.setItem('app_language', 'uz');
    localStorage.setItem('has_completed_onboarding', 'true');
    if (!localStorage.getItem(`mock_db_${CLINIC_ID}_User`)) {
      localStorage.setItem(`mock_db_${CLINIC_ID}_User`, JSON.stringify([owner, doctor]));
    }
    if (!localStorage.getItem(`mock_db_${CLINIC_ID}_Patient`)) {
      localStorage.setItem(`mock_db_${CLINIC_ID}_Patient`, JSON.stringify([
        { id: 'pat-existing', clinic_id: CLINIC_ID, full_name: 'Mavjud Bemor', phone: '998901112233', status: 'active', main_treatment_provider: doctor.id },
      ]));
    }
    if (!localStorage.getItem(`mock_db_${CLINIC_ID}_Appointment`)) {
      localStorage.setItem(`mock_db_${CLINIC_ID}_Appointment`, JSON.stringify([]));
    }
    if (!localStorage.getItem(`mock_db_${CLINIC_ID}_Service`)) {
      localStorage.setItem(`mock_db_${CLINIC_ID}_Service`, JSON.stringify([
        { id: 'svc-1', clinic_id: CLINIC_ID, name: 'Konsultatsiya', price: 50000, duration: 30, is_active: true },
      ]));
    }
    localStorage.setItem('clinic_settings', JSON.stringify({
      id: CLINIC_ID, name: 'Test Clinic', plan: 'premium', expires_at: '2099-01-01',
    }));
    localStorage.setItem('system_clinics', JSON.stringify([
      { id: CLINIC_ID, name: 'Test Clinic', status: 'Active', plan: 'premium', expires_at: '2099-01-01' },
    ]));
  }, { session, owner, doctor, CLINIC_ID });
}

async function storedPatients(page) {
  return page.evaluate((clinicId) => {
    try { return JSON.parse(localStorage.getItem(`mock_db_${clinicId}_Patient`) || '[]'); } catch { return []; }
  }, CLINIC_ID);
}

async function dialogText(page) {
  return page.locator('[role="dialog"]').allTextContents();
}

async function fillAppointmentDraft(page) {
  const timeInput = page.getByTestId('appointment-manual-time');
  await timeInput.fill('16:10');
}

async function openNewPatient(page) {
  await page.locator('[role="dialog"] button[title="Yangi bemor qo\'shish"]').click();
  await page.locator('#full_name').waitFor({ timeout: 10000 });
}

async function choosePatientDoctor(page) {
  await page.locator('[data-patient-doctor-field] [role="combobox"]').click();
  await page.locator('[data-patient-doctor-select] [role="option"]').first().click();
}

async function runViewport(browser, viewport, name) {
  const context = await browser.newContext({ viewport, locale: 'uz-UZ' });
  const page = await context.newPage();
  await mockNetwork(page);
  await seed(page);
  await page.goto(`${BASE}/appointments`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.getByRole('button', { name: /Yangi uchrashuv/i }).click({ timeout: 20000 });
  await page.getByRole('dialog').waitFor();
  await fillAppointmentDraft(page);

  const doctorTrigger = page.locator('[role="dialog"]').getByRole('combobox').first();
  await doctorTrigger.click();
  await page.getByRole('option', { name: /Dr Test/ }).click();
  const doctorLabel = (await doctorTrigger.innerText()).trim();

  await openNewPatient(page);

  // Error path: missing doctor must keep the patient sheet open.
  await page.locator('#full_name').fill('Xato Bemor');
  await page.locator('#phone').fill('901111111');
  await page.getByRole('button', { name: /^Saqlash$/ }).last().click();
  await page.getByText(/Shifokorni tanlash majburiy|majburiy/i).first().waitFor({ timeout: 5000 });
  const afterError = await dialogText(page);
  if (!afterError.some((t) => /Yangi bemor qo'shish/i.test(t))) {
    throw new Error(`${name}: patient modal closed after a rejected save`);
  }
  await page.screenshot({ path: `${ARTIFACTS}/${name}-patient-save-error.png`, fullPage: true });

  await page.locator('#full_name').fill('Yangi Test Bemor');
  await page.locator('#phone').fill('901234567');
  await choosePatientDoctor(page);
  await page.screenshot({ path: `${ARTIFACTS}/${name}-patient-before-save.png`, fullPage: true });
  await page.getByRole('button', { name: /^Saqlash$/ }).last().click();
  await page.waitForTimeout(800);
  const patientToasts = await page.locator('[data-sonner-toast][data-type="success"]').allTextContents();
  if (patientToasts.length !== 1) {
    throw new Error(`${name}: expected 1 patient success toast, got ${patientToasts.length}: ${JSON.stringify(patientToasts)}`);
  }

  await page.getByRole('dialog').filter({ hasText: /Yangi uchrashuv/i }).waitFor({ timeout: 10000 });
  const patientValue = await page.locator('[role="dialog"] input').first().inputValue();
  const timeValue = await page.getByTestId('appointment-manual-time').inputValue();
  const doctorAfter = (await page.locator('[role="dialog"]').getByRole('combobox').first().innerText()).trim();
  const patients = await storedPatients(page);
  await page.screenshot({ path: `${ARTIFACTS}/${name}-appointment-after-patient-save.png`, fullPage: true });

  if (!/Yangi Test Bemor/i.test(patientValue)) {
    throw new Error(`${name}: new patient was not selected, got "${patientValue}"`);
  }
  if (timeValue !== '16:10') {
    throw new Error(`${name}: appointment time was lost, got "${timeValue}"`);
  }
  if (doctorLabel && doctorAfter && doctorLabel !== doctorAfter) {
    throw new Error(`${name}: doctor changed from "${doctorLabel}" to "${doctorAfter}"`);
  }
  if (!patients.some((p) => p.full_name === 'Yangi Test Bemor' && p.clinic_id === CLINIC_ID)) {
    throw new Error(`${name}: patient was not persisted with clinic_id`);
  }
  if (patients.some((p) => p.full_name === 'Xato Bemor')) {
    throw new Error(`${name}: rejected patient was stored`);
  }

  await page.goto(`${BASE}/patients`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${ARTIFACTS}/${name}-patients-list.png`, fullPage: true });
  const patientsBody = await page.locator('body').innerText();
  const storedAfterNav = await storedPatients(page);
  if (!patientsBody.includes('Yangi Test Bemor')) {
    throw new Error(`${name}: patients page missing new patient. stored=${JSON.stringify(storedAfterNav.map((p) => p.full_name))} body=${patientsBody.slice(0, 400)}`);
  }

  console.log(JSON.stringify({
    name,
    patientValue,
    timeValue,
    doctorAfter,
    persisted: true,
  }));
  await context.close();
}

mkdirSync(ARTIFACTS, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  await runViewport(browser, { width: 1024, height: 558 }, 'desktop-1024');
  await runViewport(browser, { width: 375, height: 812 }, 'iphone-375');
  console.log('appointment add-patient flow ok');
} finally {
  await browser.close();
}
