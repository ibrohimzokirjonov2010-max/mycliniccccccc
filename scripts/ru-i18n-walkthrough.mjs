#!/usr/bin/env node
/**
 * DEV mocked walkthrough: select RU or EN and screenshot the main CRM screens.
 * Does not write to the clinic database.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.WALKTHROUGH_BASE || 'http://127.0.0.1:5175';
const OUT = process.env.WALKTHROUGH_OUT || '/opt/cursor/artifacts/i18n-ru-en';
mkdirSync(OUT, { recursive: true });

const CLINIC_ID = 'qa_i18n_clinic';
const PATIENT_ID = 'patient-odilov-murod';

const UZ_MARKERS = [
  "Bo'sh vaqt", "Uchrashuv qo'shish", 'Bosh sahifa', 'Rasm yuklash',
  'Profil & Xavfsizlik', 'Mening ish vaqtlarim', 'Interfeys tilini tanlang',
  'Bemorlar ro\'yxati', 'Yangi bemor', 'Keyingi bemor', 'Bugungi navbat',
  'Davolash rejalari', 'To\'lovlar', 'Xodimlar', 'Sozlamalar', 'Barchasi',
  'Saqlash', 'Bekor qilish', 'Qidirish', 'Yuklanmoqda', 'Chiqish',
  'JUMA', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya',
  'Doimiy (32)', 'Sut (20)', 'Karies', 'Tish kartasi', 'Qarzdorlik',
];

function seedScript() {
  const user = {
    id: 'user-qa-admin',
    role: 'admin',
    clinic_id: CLINIC_ID,
    name: 'QA Admin',
    full_name: 'QA Admin',
    phone: '+998901112233',
  };
  const doctor = {
    id: 'doc-1',
    role: 'doctor',
    clinic_id: CLINIC_ID,
    name: 'Karimov Aziz',
    full_name: 'Karimov Aziz',
    commission_rate: 40,
  };
  const patient = {
    id: PATIENT_ID,
    clinic_id: CLINIC_ID,
    full_name: 'Odilov Murod',
    phone: '+998901112233',
    gender: 'male',
    birth_date: '1994-03-12',
    total_debt: 400000,
  };
  const appointment = {
    id: 'appt-1',
    clinic_id: CLINIC_ID,
    patient_id: PATIENT_ID,
    patient_name: patient.full_name,
    doctor_id: doctor.id,
    doctor_name: doctor.name,
    date: '2026-12-25',
    time: '10:00',
    duration: 30,
    status: 'Scheduled',
    service_name: 'Konsultatsiya',
  };
  const plan = {
    id: 'plan-1',
    clinic_id: CLINIC_ID,
    patient_id: PATIENT_ID,
    patient_name: patient.full_name,
    name: 'Plomba 16',
    status: 'In Progress',
    total_price: 400000,
    created_date: '2026-12-20T10:00:00.000Z',
    services: [{ service_name: 'Plomba', tooth_number: '16', price: 400000, status: 'planned' }],
  };
  const payment = {
    id: 'pay-1',
    clinic_id: CLINIC_ID,
    patient_id: PATIENT_ID,
    patient_name: patient.full_name,
    amount: 200000,
    type: 'Income',
    date: '2026-12-24T10:00:00.000Z',
    payment_method: 'Cash',
  };
  return { user, doctor, patient, appointment, plan, payment };
}

async function seed(page, language) {
  const data = seedScript();
  await page.addInitScript((payload) => {
    const { user, doctor, patient, appointment, plan, payment, clinicId, language: lang } = payload;
    localStorage.setItem('dev_mock_auth', '1');
    localStorage.setItem('app_language', lang);
    localStorage.setItem('clinic_id', clinicId);
    localStorage.setItem('current_clinic_id', clinicId);
    localStorage.setItem('clinic_plan', 'premium');
    localStorage.setItem('user_data', JSON.stringify(user));
    localStorage.setItem('user_id', user.id);
    localStorage.setItem('user_role', 'admin');
    localStorage.setItem('has_completed_onboarding', 'true');
    localStorage.setItem(`mock_db_${clinicId}_User`, JSON.stringify([user, doctor]));
    localStorage.setItem(`mock_db_${clinicId}_Patient`, JSON.stringify([patient]));
    localStorage.setItem(`mock_db_${clinicId}_Appointment`, JSON.stringify([appointment]));
    localStorage.setItem(`mock_db_${clinicId}_TreatmentPlan`, JSON.stringify([plan]));
    localStorage.setItem(`mock_db_${clinicId}_Payment`, JSON.stringify([payment]));
    localStorage.setItem(`mock_db_${clinicId}_Service`, JSON.stringify([
      { id: 'svc-1', clinic_id: clinicId, name: 'Plomba', price: 400000, category: 'Terapiya' },
    ]));
    localStorage.setItem(`mock_db_${clinicId}_Implant`, JSON.stringify([]));
  }, { ...data, clinicId: CLINIC_ID, language });
}

function leftoverUzbek(text) {
  return UZ_MARKERS.filter((phrase) => {
    if (phrase.length <= 2) {
      return new RegExp(`(?:^|\\s)${phrase}(?:\\s|$)`).test(text);
    }
    return text.includes(phrase);
  });
}

async function capture(page, name, viewport) {
  await page.setViewportSize(viewport);
  await page.waitForTimeout(800);
  const file = `${OUT}/${name}.png`;
  await page.screenshot({ path: file, fullPage: true });
  const text = await page.locator('body').innerText();
  return { name, file, leftovers: leftoverUzbek(text), sample: text.slice(0, 400) };
}

const screens = [
  { name: 'dashboard', path: '/admin/dashboard' },
  { name: 'patients', path: '/patients' },
  { name: 'patient-profile', path: `/patients/${PATIENT_ID}` },
  { name: 'calendar', path: '/appointments' },
  { name: 'treatment-plans', path: '/treatment-plans' },
  { name: 'payments', path: '/payments' },
  { name: 'implants', path: '/implants' },
  { name: 'staff', path: '/staff' },
  { name: 'settings', path: '/settings' },
  { name: 'marketing', path: '/marketing' },
  { name: 'landing', path: '/landing' },
  { name: 'login', path: '/login' },
];

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
});

const report = [];
for (const language of ['ru', 'en']) {
  for (const viewport of [
    { label: 'iphone', width: 375, height: 812 },
    { label: 'desktop', width: 1280, height: 800 },
  ]) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      locale: language === 'ru' ? 'ru-RU' : 'en-GB',
    });
    const page = await context.newPage();
    await seed(page, language);
    if (viewport.label === 'iphone') {
      await page.addInitScript(() => {
        document.documentElement.style.setProperty('--app-safe-top', '59px');
        document.documentElement.style.setProperty('--app-safe-bottom', '34px');
      });
    }
    for (const screen of screens) {
      if (screen.name === 'login') {
        await page.addInitScript(() => {
          localStorage.removeItem('dev_mock_auth');
          localStorage.removeItem('user_data');
        });
      }
      await page.goto(`${BASE}${screen.path}`, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(1200);
      report.push(await capture(page, `${language}-${viewport.label}-${screen.name}`, viewport));
    }

    if (viewport.label === 'iphone') {
      await seed(page, language);
      await page.goto(`${BASE}/appointments`, { waitUntil: 'networkidle' }).catch(() => {});
      const add = page.getByRole('button', { name: /Новый|New|прием|запись|appointment/i }).first();
      if (await add.count()) {
        await add.click().catch(() => {});
        await page.waitForTimeout(800);
        report.push(await capture(page, `${language}-iphone-new-appointment`, viewport));
      }
      await page.goto(`${BASE}/patients`, { waitUntil: 'networkidle' }).catch(() => {});
      const addPatient = page.getByRole('button', { name: /Новый|New|пациент|patient/i }).first();
      if (await addPatient.count()) {
        await addPatient.click().catch(() => {});
        await page.waitForTimeout(800);
        report.push(await capture(page, `${language}-iphone-new-patient`, viewport));
      }
      await page.goto(`${BASE}/patients/${PATIENT_ID}`, { waitUntil: 'networkidle' }).catch(() => {});
      const tooth = page.locator('[data-fdi], button').filter({ hasText: /^16$/ }).first();
      if (await tooth.count()) {
        await tooth.click().catch(() => {});
        await page.waitForTimeout(800);
        report.push(await capture(page, `${language}-iphone-tooth-sheet`, viewport));
      }
    }
    await context.close();
  }
}

await browser.close();
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
const remaining = report.filter((row) => row.leftovers.length);
console.log(JSON.stringify({ shots: report.length, remaining: remaining.map((row) => ({ name: row.name, leftovers: row.leftovers, sample: row.sample })) }, null, 2));
