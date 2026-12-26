/**
 * Mocked Playwright check: a 15:00 appointment stays visible on a day whose
 * working hours end at 14:00. Does not write production data.
 *
 *   node scripts/assert-out-of-hours-appointments.mjs
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5175';
const CLINIC_ID = 'clinic-test';
const USER_ID = 'user-owner-1';
const DOCTOR_ID = 'user-doctor-1';
const ARTIFACTS = process.env.ARTIFACT_DIR || '/opt/cursor/artifacts';
const DAY = '2026-12-26';
const PATIENT = 'Tashqari Bemor';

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

const saturdayHours = {
  1: { active: true, start: '09:00', end: '18:00' },
  2: { active: true, start: '09:00', end: '18:00' },
  3: { active: true, start: '09:00', end: '18:00' },
  4: { active: true, start: '09:00', end: '18:00' },
  5: { active: true, start: '09:00', end: '18:00' },
  6: { active: true, start: '09:00', end: '14:00' },
  0: { active: false, start: '09:00', end: '14:00' },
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
  workingHours: saturdayHours,
  notes: `[TECH_DATA]${JSON.stringify({ workingHours: saturdayHours })}[END_TECH]`,
};

const appointment = {
  id: 'appt-ooh-1500',
  clinic_id: CLINIC_ID,
  patient_id: 'pat-ooh',
  patient_name: PATIENT,
  doctor_id: DOCTOR_ID,
  doctor_name: 'Dr Test',
  date: DAY,
  time: '15:00',
  duration: 30,
  status: 'Scheduled',
  service_name: 'Konsultatsiya',
};

const patient = {
  id: 'pat-ooh',
  clinic_id: CLINIC_ID,
  full_name: PATIENT,
  phone: '998901112233',
  status: 'active',
  main_treatment_provider: DOCTOR_ID,
};

function restRows(url) {
  if (url.includes('/rest/v1/clinics')) {
    return [{
      id: CLINIC_ID,
      name: 'Test Clinic',
      plan: 'premium',
      status: 'Active',
      expires_at: '2099-01-01',
      monthly_fee: 0,
      calendar_start_hour: 9,
      calendar_end_hour: 18,
    }];
  }
  if (url.includes('/rest/v1/users')) return [owner, doctor];
  if (url.includes('/rest/v1/appointments')) return [appointment];
  if (url.includes('/rest/v1/patients')) return [patient];
  if (url.includes('/rest/v1/services')) {
    return [{ id: 'svc-1', clinic_id: CLINIC_ID, name: 'Konsultatsiya', price: 50000, duration: 30, is_active: true }];
  }
  return [];
}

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
    if (url.includes('/rest/v1/')) {
      const rows = restRows(url);
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'content-range': rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0' },
        body: JSON.stringify(rows),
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
  await page.addInitScript(({ session, owner, doctor, patient, appointment, CLINIC_ID }) => {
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
    localStorage.setItem(`mock_db_${CLINIC_ID}_User`, JSON.stringify([owner, doctor]));
    localStorage.setItem(`mock_db_${CLINIC_ID}_Patient`, JSON.stringify([patient]));
    localStorage.setItem(`mock_db_${CLINIC_ID}_Appointment`, JSON.stringify([appointment]));
    localStorage.setItem(`mock_db_${CLINIC_ID}_Service`, JSON.stringify([
      { id: 'svc-1', clinic_id: CLINIC_ID, name: 'Konsultatsiya', price: 50000, duration: 30, is_active: true },
    ]));
    localStorage.setItem('clinic_settings', JSON.stringify({
      id: CLINIC_ID, name: 'Test Clinic', plan: 'premium', expires_at: '2099-01-01',
      calendar_start_hour: 9, calendar_end_hour: 18,
    }));
  }, { session, owner, doctor, patient, appointment, CLINIC_ID });
}

async function assertSafeArea(page, name) {
  const bottoms = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll('button, a, [role="button"]')];
    return nodes
      .map((el) => {
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        if (style.visibility === 'hidden' || style.display === 'none' || rect.width < 2 || rect.height < 2) return null;
        if (style.position !== 'fixed' && style.position !== 'sticky') return null;
        if (rect.bottom < 0 || rect.top > window.innerHeight) return null;
        return { bottom: rect.bottom, position: style.position, label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40) };
      })
      .filter(Boolean);
  });
  const overflow = bottoms.filter((row) => row.bottom > 778.5);
  if (overflow.length) {
    throw new Error(`${name}: interactive control below 778px: ${JSON.stringify(overflow.slice(0, 5))}`);
  }
}

async function runMobile(browser) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: 'uz-UZ' });
  const page = await context.newPage();
  await mockNetwork(page);
  await seed(page);
  await page.goto(`${BASE}/appointments`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.getByTestId('mobile-cal-doctor-chips').waitFor({ timeout: 20000 });
  await page.getByTestId('mobile-cal-doctor-chips').getByRole('button', { name: 'Dr Test' }).click();
  await page.getByText(PATIENT).first().waitFor({ timeout: 20000 });
  await page.getByText(PATIENT).first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const body = await page.locator('body').innerText();
  if (!new RegExp(PATIENT, 'i').test(body) || !body.includes('15:00')) {
    throw new Error(`iphone-375: 15:00 appointment missing. body=${body.slice(0, 500)}`);
  }
  if (!/Ish vaqtidan tashqari/i.test(body)) {
    throw new Error('iphone-375: missing out-of-hours label');
  }
  if (await page.locator('[data-testid="free-slot-15:00"]').count()) {
    throw new Error('iphone-375: empty 15:00 slot became bookable');
  }
  await page.screenshot({ path: `${ARTIFACTS}/iphone-375-ooh-1500.png`, fullPage: true });
  await page.getByText(PATIENT).first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await assertSafeArea(page, 'iphone-375');
  await page.screenshot({ path: `${ARTIFACTS}/iphone-375-ooh-1500-card.png` });
  await page.getByTestId('mobile-cal-doctor-chips').getByRole('button', { name: 'Barcha' }).click();
  await page.getByText(PATIENT).first().waitFor({ timeout: 8000 });
  await page.getByText(PATIENT).first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${ARTIFACTS}/iphone-375-ooh-1500-barcha.png` });
  await context.close();
}

async function runDesktop(browser) {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, locale: 'uz-UZ' });
  const page = await context.newPage();
  await mockNetwork(page);
  await seed(page);
  await page.goto(`${BASE}/appointments`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.getByText(PATIENT).first().waitFor({ timeout: 20000 });
  const dayBody = await page.locator('body').innerText();
  if (!new RegExp(PATIENT, 'i').test(dayBody) || !dayBody.includes('15:00')) {
    throw new Error(`desktop-1024 day: 15:00 appointment missing. body=${dayBody.slice(0, 500)}`);
  }
  if (!/Ish vaqtidan tashqari/i.test(dayBody)) {
    throw new Error('desktop-1024 day: missing out-of-hours label');
  }
  await page.screenshot({ path: `${ARTIFACTS}/desktop-1024-ooh-day.png`, fullPage: true });

  await page.getByRole('tab', { name: /Haftalik/i }).click();
  await page.getByText(PATIENT).first().waitFor({ timeout: 15000 });
  const weekBody = await page.locator('body').innerText();
  if (!new RegExp(PATIENT, 'i').test(weekBody) || !weekBody.includes('15:00')) {
    throw new Error(`desktop-1024 week: 15:00 appointment missing. body=${weekBody.slice(0, 500)}`);
  }
  if (!/Ish vaqtidan tashqari/i.test(weekBody)) {
    throw new Error('desktop-1024 week: missing out-of-hours label');
  }
  await page.screenshot({ path: `${ARTIFACTS}/desktop-1024-ooh-week.png`, fullPage: true });
  await context.close();
}

mkdirSync(ARTIFACTS, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  await runMobile(browser);
  await runDesktop(browser);
  console.log('out-of-hours appointment grid ok');
} finally {
  await browser.close();
}
