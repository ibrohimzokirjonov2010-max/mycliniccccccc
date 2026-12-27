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
const ALIYEV_ID = 'user-doctor-aliyev';
const KARIMOVA_ID = 'user-doctor-karimova';
const ARTIFACTS = process.env.ARTIFACT_DIR || '/opt/cursor/artifacts';
const DAY = '2026-12-26';

const LANG = {
  uz: {
    locale: 'uz-UZ',
    weekly: /Haftalik/i,
    grid: /Jadval/i,
    all: 'Barchasi',
    full: 'Ish vaqtidan tashqari',
    short: 'Tashqari',
  },
  ru: {
    locale: 'ru-RU',
    weekly: /Неделя/i,
    grid: /Сетка/i,
    all: 'Все врачи',
    full: 'Вне рабочего времени',
    short: 'Вне граф.',
  },
  en: {
    locale: 'en-US',
    weekly: /Weekly/i,
    grid: /Grid/i,
    all: 'All',
    full: 'Outside working hours',
    short: 'Off-hours',
  },
};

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

const weekdayHours = {
  1: { active: true, start: '09:00', end: '18:00' },
  2: { active: true, start: '09:00', end: '18:00' },
  3: { active: true, start: '09:00', end: '18:00' },
  4: { active: true, start: '09:00', end: '18:00' },
  5: { active: true, start: '09:00', end: '18:00' },
  0: { active: false, start: '09:00', end: '14:00' },
};

const aliyevHours = { ...weekdayHours, 6: { active: true, start: '09:00', end: '14:00' } };
const karimovaHours = { ...weekdayHours, 6: { active: true, start: '09:00', end: '18:00' } };

const owner = {
  id: USER_ID,
  clinic_id: CLINIC_ID,
  username: 'owner',
  name: 'Clinic Owner',
  full_name: 'Clinic Owner',
  role: 'admin',
};

function doctorRow(id, name, hours) {
  return {
    id,
    clinic_id: CLINIC_ID,
    username: name.toLowerCase().replace(/\s+/g, ''),
    name,
    full_name: name,
    role: 'doctor',
    workingHours: hours,
    notes: `[TECH_DATA]${JSON.stringify({ workingHours: hours })}[END_TECH]`,
  };
}

const aliyev = doctorRow(ALIYEV_ID, 'Dr Aliyev', aliyevHours);
const karimova = doctorRow(KARIMOVA_ID, 'Dr Karimova', karimovaHours);

const appointments = [
  {
    id: 'appt-aliyev-1500',
    clinic_id: CLINIC_ID,
    patient_id: 'pat-aliyev',
    patient_name: 'Aliyev Bemor',
    doctor_id: ALIYEV_ID,
    doctor_name: 'Dr Aliyev',
    date: DAY,
    time: '15:00',
    duration: 30,
    status: 'Scheduled',
    service_name: 'Konsultatsiya',
  },
  {
    id: 'appt-karimova-1500',
    clinic_id: CLINIC_ID,
    patient_id: 'pat-karimova',
    patient_name: 'Karimova Bemor',
    doctor_id: KARIMOVA_ID,
    doctor_name: 'Dr Karimova',
    date: DAY,
    time: '15:00',
    duration: 30,
    status: 'Scheduled',
    service_name: 'Konsultatsiya',
  },
];

const patients = [
  { id: 'pat-aliyev', clinic_id: CLINIC_ID, full_name: 'Aliyev Bemor', phone: '998901112233', status: 'active', main_treatment_provider: ALIYEV_ID },
  { id: 'pat-karimova', clinic_id: CLINIC_ID, full_name: 'Karimova Bemor', phone: '998901112244', status: 'active', main_treatment_provider: KARIMOVA_ID },
];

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
  if (url.includes('/rest/v1/users')) return [owner, aliyev, karimova];
  if (url.includes('/rest/v1/appointments')) return appointments;
  if (url.includes('/rest/v1/patients')) return patients;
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

async function seed(page, language) {
  await page.addInitScript(({ session, owner, aliyev, karimova, patients, appointments, CLINIC_ID, language }) => {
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
    localStorage.setItem('app_language', language);
    localStorage.setItem('has_completed_onboarding', 'true');
    localStorage.setItem(`mock_db_${CLINIC_ID}_User`, JSON.stringify([owner, aliyev, karimova]));
    localStorage.setItem(`mock_db_${CLINIC_ID}_Patient`, JSON.stringify(patients));
    localStorage.setItem(`mock_db_${CLINIC_ID}_Appointment`, JSON.stringify(appointments));
    localStorage.setItem(`mock_db_${CLINIC_ID}_Service`, JSON.stringify([
      { id: 'svc-1', clinic_id: CLINIC_ID, name: 'Konsultatsiya', price: 50000, duration: 30, is_active: true },
    ]));
    localStorage.setItem('clinic_settings', JSON.stringify({
      id: CLINIC_ID, name: 'Test Clinic', plan: 'premium', expires_at: '2099-01-01',
      calendar_start_hour: 9, calendar_end_hour: 18,
    }));
  }, { session, owner, aliyev, karimova, patients, appointments, CLINIC_ID, language });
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

async function assertNoTruncation(page, name, selector) {
  const clipped = await page.locator(selector).evaluateAll((nodes) => nodes
    .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
    .map((el) => ({ text: (el.textContent || '').trim(), sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight })));
  if (clipped.length) {
    throw new Error(`${name}: truncated label ${JSON.stringify(clipped)}`);
  }
}

async function assertNoOverlap(page, name, selector) {
  const boxes = await page.locator(selector).evaluateAll((nodes) => nodes.map((el) => {
    const rect = el.getBoundingClientRect();
    return { id: el.getAttribute('data-testid'), text: (el.textContent || '').trim().slice(0, 40), x: rect.x, y: rect.y, w: rect.width, h: rect.height, r: rect.right, b: rect.bottom };
  }).filter((box) => box.w > 2 && box.h > 2));
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i];
      const b = boxes[j];
      const overlap = a.x < b.r - 1 && a.r > b.x + 1 && a.y < b.b - 1 && a.b > b.y + 1;
      if (overlap) {
        throw new Error(`${name}: overlapping cards ${JSON.stringify([a, b])}`);
      }
    }
  }
}

async function runMobile(browser) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: 'uz-UZ' });
  const page = await context.newPage();
  await mockNetwork(page);
  await seed(page, 'uz');
  await page.goto(`${BASE}/appointments`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.getByTestId('mobile-cal-doctor-chips').waitFor({ timeout: 20000 });
  await page.getByTestId('mobile-cal-doctor-chips').getByRole('button', { name: 'Dr Aliyev' }).click();
  await page.getByText('Aliyev Bemor').first().waitFor({ timeout: 20000 });
  await page.getByText('Aliyev Bemor').first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const body = await page.locator('body').innerText();
  if (!/Aliyev Bemor/i.test(body) || !body.includes('15:00')) {
    throw new Error(`iphone-375: 15:00 appointment missing. body=${body.slice(0, 500)}`);
  }
  if (!/Ish vaqtidan tashqari/i.test(body)) {
    throw new Error('iphone-375: missing out-of-hours label');
  }
  if (await page.locator('[data-testid="free-slot-15:00"]').count()) {
    throw new Error('iphone-375: empty 15:00 slot became bookable');
  }
  await page.screenshot({ path: `${ARTIFACTS}/iphone-375-ooh-1500.png`, fullPage: true });
  await page.getByText('Aliyev Bemor').first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await assertSafeArea(page, 'iphone-375');
  await page.screenshot({ path: `${ARTIFACTS}/iphone-375-ooh-1500-card.png` });
  await page.getByTestId('mobile-cal-doctor-chips').getByRole('button', { name: 'Barcha' }).click();
  await page.getByText('Aliyev Bemor').first().waitFor({ timeout: 8000 });
  await page.getByText('Aliyev Bemor').first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${ARTIFACTS}/iphone-375-ooh-1500-barcha.png` });
  await context.close();
}

async function runDesktop(browser, viewport, language) {
  const copy = LANG[language];
  const tag = `${viewport.width}-${language}`;
  const context = await browser.newContext({ viewport, locale: copy.locale });
  const page = await context.newPage();
  await mockNetwork(page);
  await seed(page, language);
  await page.goto(`${BASE}/appointments`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.getByText('Aliyev Bemor').first().waitFor({ timeout: 20000 });
  await page.getByText('Karimova Bemor').first().waitFor({ timeout: 8000 });

  const aliyevDay = page.locator('[data-testid="day-appt-card"][data-outside-hours="true"]').filter({ hasText: /Aliyev Bemor/i });
  const karimovaDay = page.locator('[data-testid="day-appt-card"]').filter({ hasText: /Karimova Bemor/i });
  if (!(await aliyevDay.count())) throw new Error(`${tag} day: Aliyev 15:00 card is not marked out of hours`);
  if (await karimovaDay.getAttribute('data-outside-hours') === 'true') {
    throw new Error(`${tag} day: Karimova 15:00 card was marked out of hours`);
  }
  await assertNoTruncation(page, `${tag} day labels`, '[data-testid="out-of-hours-label"], [data-testid="out-of-hours-badge"]');
  await assertNoOverlap(page, `${tag} day cards`, '[data-testid="day-appt-card"]');
  const dayBadge = aliyevDay.locator('[data-testid="out-of-hours-badge"]');
  if (!(await dayBadge.count())) throw new Error(`${tag} day: missing compact out-of-hours badge`);
  if ((await dayBadge.first().getAttribute('aria-label')) !== copy.full) {
    throw new Error(`${tag} day: badge aria-label is not the full out-of-hours text`);
  }
  await page.screenshot({ path: `${ARTIFACTS}/desktop-${tag}-ooh-day.png`, fullPage: true });

  await page.getByRole('tab', { name: copy.weekly }).click();
  await page.getByRole('button', { name: 'Dr Aliyev' }).click();
  await page.locator(`[data-testid="week-slot-${DAY}-15:00"]`).scrollIntoViewIfNeeded();
  await page.locator('[data-testid="week-appt-card"]').filter({ hasText: /Aliyev Bemor/i }).waitFor({ timeout: 15000 });
  const aliyevWeek = page.locator('[data-testid="week-appt-card"]').filter({ hasText: /Aliyev Bemor/i });
  if ((await aliyevWeek.getAttribute('data-outside-hours')) !== 'true') {
    throw new Error(`${tag} week Aliyev chip: 15:00 card is not marked by Aliyev hours`);
  }
  const weekBadge = aliyevWeek.locator('[data-testid="out-of-hours-badge"]');
  if (!(await weekBadge.count()) || (await weekBadge.first().getAttribute('aria-label')) !== copy.full) {
    throw new Error(`${tag} week Aliyev chip: missing full out-of-hours aria-label`);
  }
  const weekSlot = page.locator(`[data-testid="week-slot-${DAY}-15:00"]`);
  if ((await weekSlot.getAttribute('data-outside-hours')) !== 'true') {
    throw new Error(`${tag} week Aliyev chip: 15:00 row is not shaded`);
  }
  await assertNoTruncation(page, `${tag} week Aliyev labels`, '[data-testid="out-of-hours-label"], [data-testid="out-of-hours-badge"]');
  await page.screenshot({ path: `${ARTIFACTS}/desktop-${tag}-ooh-week-aliyev.png`, fullPage: true });

  await page.getByRole('button', { name: copy.all }).click();
  await page.locator(`[data-testid="week-slot-${DAY}-15:00"]`).scrollIntoViewIfNeeded();
  await page.locator(`[data-testid="week-slot-${DAY}-15:00"] [data-testid="week-appt-card"]`).first().waitFor({ timeout: 8000 });
  const cards = page.locator(`[data-testid="week-slot-${DAY}-15:00"] [data-testid="week-appt-card"]`);
  if ((await cards.count()) < 2) throw new Error(`${tag} week Barcha: expected two 15:00 cards`);
  await assertNoOverlap(page, `${tag} week Barcha cards`, `[data-testid="week-slot-${DAY}-15:00"] [data-testid="week-appt-card"]`);
  const aliyevAll = cards.filter({ hasText: /Aliyev Bemor/i });
  const karimovaAll = cards.filter({ hasText: /Karimova Bemor/i });
  if ((await aliyevAll.getAttribute('data-outside-hours')) !== 'true') {
    throw new Error(`${tag} week Barcha: Aliyev card is not marked by his own hours`);
  }
  if ((await karimovaAll.getAttribute('data-outside-hours')) === 'true') {
    throw new Error(`${tag} week Barcha: Karimova card was marked out of hours`);
  }
  if ((await weekSlot.getAttribute('data-outside-hours')) === 'true') {
    throw new Error(`${tag} week Barcha: 15:00 row shaded even though Karimova still works`);
  }
  await assertNoTruncation(page, `${tag} week Barcha labels`, '[data-testid="out-of-hours-label"], [data-testid="out-of-hours-badge"]');
  await page.screenshot({ path: `${ARTIFACTS}/desktop-${tag}-ooh-week-barcha.png`, fullPage: true });
  await context.close();
}

mkdirSync(ARTIFACTS, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  await runMobile(browser);
  for (const width of [1024, 1280]) {
    for (const language of ['uz', 'ru', 'en']) {
      await runDesktop(browser, { width, height: 800 }, language);
    }
  }
  console.log('out-of-hours appointment grid ok');
} finally {
  await browser.close();
}
