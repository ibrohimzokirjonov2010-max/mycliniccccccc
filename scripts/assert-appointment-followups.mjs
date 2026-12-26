/**
 * Follow-up checks after merging main:
 * - appointment + 2 services shows exactly one success toast
 * - mobile doctor filter still shows the new appointment after save
 *
 *   node scripts/assert-appointment-followups.mjs
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5175';
const CLINIC_ID = 'clinic-test';
const USER_ID = 'user-owner-1';
const DOCTOR_ID = 'user-doctor-aliyev';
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
    app_metadata: { crm_user_id: USER_ID, crm_role: 'admin', clinic_id: CLINIC_ID },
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
  username: 'aliyev',
  name: 'Dr Aliyev',
  full_name: 'Dr Aliyev',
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
        body: JSON.stringify({
          id: CLINIC_ID, name: 'Test Clinic', plan: 'premium', status: 'Active',
          expires_at: '2099-01-01', monthly_fee: 0, logo: null,
        }),
      });
    }
    if (url.includes('/rest/v1/')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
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
        { id: 'svc-2', clinic_id: CLINIC_ID, name: 'Rentgen', price: 30000, duration: 10, is_active: true },
      ]));
    }
    localStorage.setItem('clinic_settings', JSON.stringify({
      id: CLINIC_ID, name: 'Test Clinic', plan: 'premium', expires_at: '2099-01-01',
    }));
  }, { session, owner, doctor, CLINIC_ID });
}

async function successToasts(page) {
  return page.locator('[data-sonner-toast][data-type="success"]').allTextContents();
}

async function fillAppointment(page) {
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder(/Ism yoki telefon/i).click();
  await page.getByText('Mavjud Bemor').first().click();
  const doctorTrigger = dialog.getByRole('combobox').first();
  await doctorTrigger.click();
  await page.getByRole('option', { name: /Dr Aliyev/ }).click();
  await page.getByTestId('appointment-manual-time').fill('16:10');
  await page.getByRole('button', { name: 'Konsultatsiya' }).click();
  await page.getByRole('button', { name: 'Rentgen' }).click();
}

async function saveAppointment(page) {
  await page.getByRole('dialog').getByRole('button', { name: /^Saqlash$/ }).click();
  await page.waitForTimeout(1200);
}

async function runDesktop(browser) {
  const context = await browser.newContext({ viewport: { width: 1024, height: 558 }, locale: 'uz-UZ' });
  const page = await context.newPage();
  await mockNetwork(page);
  await seed(page);
  await page.goto(`${BASE}/appointments`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Yangi uchrashuv/i }).waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: /Yangi uchrashuv/i }).click();
  await fillAppointment(page);
  await saveAppointment(page);
  const toasts = await successToasts(page);
  await page.screenshot({ path: `${ARTIFACTS}/desktop-1024-two-service-toasts.png`, fullPage: true });
  if (toasts.length !== 1) {
    throw new Error(`desktop: expected 1 success toast, got ${toasts.length}: ${JSON.stringify(toasts)}`);
  }
  console.log(JSON.stringify({ name: 'desktop-1024', successToasts: toasts }));
  await context.close();
}

async function runMobileOtherDateAllDoctors(browser) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: 'uz-UZ' });
  const page = await context.newPage();
  await mockNetwork(page);
  await seed(page);
  await page.goto(`${BASE}/appointments`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('mobile-cal-doctor-chips').waitFor({ timeout: 20000 });
  await page.getByTestId('mobile-cal-doctor-chips').getByRole('button', { name: 'Barcha' }).click();
  await page.getByRole('button', { name: /Yangi uchrashuv/i }).click();
  const dateField = page.locator('[data-testid="appointment-schedule-card"] input[placeholder="kk.oo.yyyy"]');
  await dateField.click();
  await dateField.fill('28.12.2026');
  await dateField.blur();
  await fillAppointment(page);
  await page.getByTestId('appointment-manual-time').fill('11:00');
  await saveAppointment(page);
  await page.getByText('Mavjud Bemor').first().waitFor({ timeout: 8000 });
  const allChip = page.getByTestId('mobile-cal-doctor-chips').getByRole('button', { name: 'Barcha' });
  const chipClass = await allChip.getAttribute('class');
  const freeAt11 = await page.getByTestId('free-slot-11:00').count();
  await page.screenshot({ path: `${ARTIFACTS}/iphone-375-other-date-barcha.png`, fullPage: true });
  if (!chipClass || !chipClass.includes('bg-slate-900')) {
    throw new Error('iphone other date Barcha: chip did not stay on Barcha');
  }
  if (freeAt11 > 0) {
    throw new Error('iphone other date Barcha: 11:00 card missing without reload');
  }
  console.log(JSON.stringify({ name: 'iphone-375-other-date-barcha', visible: true, chip: 'Barcha', reloaded: false }));
  await context.close();
}

async function runMobileOtherDate(browser) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: 'uz-UZ' });
  const page = await context.newPage();
  await mockNetwork(page);
  await seed(page);
  await page.goto(`${BASE}/appointments`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('mobile-cal-doctor-chips').waitFor({ timeout: 20000 });
  await page.getByTestId('mobile-cal-doctor-chips').getByRole('button', { name: 'Clinic Owner' }).click();
  await page.getByRole('button', { name: /Yangi uchrashuv/i }).click();
  const dateField = page.locator('[data-testid="appointment-schedule-card"] input[placeholder="kk.oo.yyyy"]');
  await dateField.click();
  await dateField.fill('28.12.2026');
  await dateField.blur();
  await fillAppointment(page);
  await page.getByTestId('appointment-manual-time').fill('11:00');
  await saveAppointment(page);
  await page.getByText('28').first().waitFor({ timeout: 8000 });
  const aliyevChip = page.getByTestId('mobile-cal-doctor-chips').getByRole('button', { name: 'Dr Aliyev' });
  const chipClass = await aliyevChip.getAttribute('class');
  const card = page.getByText('Mavjud Bemor').first();
  await card.scrollIntoViewIfNeeded();
  await card.waitFor({ timeout: 8000 });
  const freeAt11 = await page.getByTestId('free-slot-11:00').count();
  await page.screenshot({ path: `${ARTIFACTS}/iphone-375-other-date-after-save.png`, fullPage: true });
  const body = await page.locator('body').innerText();
  if (!/28/.test(body) || !/DEKABR|dekabr/i.test(body)) {
    throw new Error(`iphone other date: calendar did not move to 28 Dec. body=${body.slice(0, 400)}`);
  }
  if (!chipClass || !chipClass.includes('bg-slate-900')) {
    throw new Error('iphone other date: doctor chip did not switch to Dr Aliyev');
  }
  if (freeAt11 > 0 || !/Mavjud Bemor/.test(body) || !/11:00/.test(body)) {
    throw new Error(`iphone other date: 11:00 card missing without reload. freeAt11=${freeAt11} body=${body.slice(0, 500)}`);
  }
  await page.getByTestId('mobile-cal-doctor-chips').getByRole('button', { name: 'Barcha' }).click();
  await page.getByText('Mavjud Bemor').first().waitFor({ timeout: 5000 });
  const freeAt11All = await page.getByTestId('free-slot-11:00').count();
  if (freeAt11All > 0) {
    throw new Error('iphone other date: 11:00 card missing on Barcha without reload');
  }
  const reminders = await page.evaluate((clinicId) => {
    try { return JSON.parse(localStorage.getItem(`mock_db_${clinicId}_ScheduledNotification`) || '[]'); } catch { return []; }
  }, CLINIC_ID);
  if (reminders.length < 1) {
    throw new Error(`iphone other date: reminder write was not exercised: ${JSON.stringify(reminders)}`);
  }
  console.log(JSON.stringify({ name: 'iphone-375-other-date', visible: true, doctor: 'Dr Aliyev', reminders: reminders.length, reloaded: false }));
  await context.close();
}

async function runMobileReminderFailure(browser) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: 'uz-UZ' });
  const page = await context.newPage();
  await mockNetwork(page);
  await seed(page);
  await page.addInitScript(() => {
    localStorage.setItem('__qa_fail_scheduled_notification', '1');
  });
  await page.goto(`${BASE}/appointments`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('mobile-cal-doctor-chips').waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: /Yangi uchrashuv/i }).click();
  await fillAppointment(page);
  await saveAppointment(page);
  const warning = page.getByText('Uchrashuv saqlandi, lekin eslatmalar rejalashtirilmadi');
  await warning.waitFor({ timeout: 8000 });
  await page.screenshot({ path: `${ARTIFACTS}/iphone-375-reminder-warning.png`, fullPage: true });
  console.log(JSON.stringify({ name: 'iphone-375-reminder-failure', warning: true }));
  await context.close();
}

async function runMobile(browser) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: 'uz-UZ' });
  const page = await context.newPage();
  await mockNetwork(page);
  await seed(page);
  await page.goto(`${BASE}/appointments`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('mobile-cal-doctor-chips').waitFor({ timeout: 20000 });
  await page.getByTestId('mobile-cal-doctor-chips').getByRole('button', { name: 'Dr Aliyev' }).click();
  await page.getByRole('button', { name: /Yangi uchrashuv/i }).click();
  await fillAppointment(page);
  await saveAppointment(page);
  const toasts = await successToasts(page);
  await page.screenshot({ path: `${ARTIFACTS}/iphone-375-doctor-filter-after-save.png`, fullPage: true });
  const body = await page.locator('body').innerText();
  const stored = await page.evaluate((clinicId) => {
    try { return JSON.parse(localStorage.getItem(`mock_db_${clinicId}_Appointment`) || '[]'); } catch { return []; }
  }, CLINIC_ID);
  if (toasts.length !== 1) {
    throw new Error(`iphone: expected 1 success toast, got ${toasts.length}: ${JSON.stringify(toasts)}`);
  }
  if (!stored.some((row) => String(row.doctor_id) === DOCTOR_ID && String(row.patient_name || '').includes('Mavjud'))) {
    throw new Error(`iphone: appointment was not stored for Dr Aliyev: ${JSON.stringify(stored)}`);
  }
  const card = page.getByText('Mavjud Bemor').first();
  await card.scrollIntoViewIfNeeded();
  await card.waitFor({ timeout: 5000 });
  await page.screenshot({ path: `${ARTIFACTS}/iphone-375-doctor-filter-card.png`, fullPage: true });
  if (!/Mavjud Bemor/.test(body)) {
    throw new Error(`iphone: saved appointment not visible under Dr Aliyev filter. body=${body.slice(0, 500)}`);
  }
  console.log(JSON.stringify({ name: 'iphone-375', successToasts: toasts, visible: true, stored: stored.length }));
  await context.close();
}

mkdirSync(ARTIFACTS, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  await runDesktop(browser);
  await runMobile(browser);
  await runMobileOtherDate(browser);
  await runMobileOtherDateAllDoctors(browser);
  await runMobileReminderFailure(browser);
  console.log('appointment follow-ups ok');
} finally {
  await browser.close();
}
