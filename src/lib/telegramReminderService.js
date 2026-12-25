/**
 * telegramReminderService.js
 * 
 * To'g'ridan-to'g'ri brauzerdan Telegram Bot API ga xabar yuboradi.
 * Backend kerak emas — Supabase + Telegram API orqali ishlaydi.
 * 
 * Xususiyatlar:
 *  - 2 soat oldin tasdiqlash xabari (inline tugmali)
 *  - Ertalab 07:00 da reminder
 *  - Test xabari yuborish
 */

import { assertClinicNotExpired } from '@/lib/clinicExpiry';
import { displayBrandName } from '@/lib/brand';
import { serverAccessToken, CLINIC_PUBLIC_COLUMNS } from '@/api/supabaseClient';
import { selectWithoutMissingColumn } from '@/api/missingColumn';
import { supabaseUserHeaders } from '@/lib/supabaseUserHeaders';
import { translate } from '@/lib/appTranslate.js';

// Telegram bot token endi FAQAT serverda (api/agent.js ?action=telegram-*). Brauzerda token yo'q.
const TG_PROXY = '/api/agent';
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://zvyggjldzkxwufpnaatr.supabase.co';
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

// The anon key is only the apikey header. Data reads use the signed-in JWT.
// anon has no GRANT on appointments, so a bearer anon key is 401 / 42501.

async function userRestHeaders(extra = {}) {
  const headers = supabaseUserHeaders(SUPABASE_KEY, await serverAccessToken());
  if (!headers) return null;
  return { ...headers, ...extra };
}

const TASHKENT_OFFSET = 5; // UTC+5

// /start polling uchun oxirgi update ID ni xotirda saqlaymiz
let _lastUpdateId = 0;

// Token yo'q yoki Telegram uni rad etganda (401/403/404) polling butunlay to'xtaydi.
// Holat localStorage'da token oxiriga bog'lab saqlanadi — sahifa yangilanganda ham qayta so'rov
// yuborilmaydi; token almashtirilsa (yangi deploy) flag avtomatik yangilanadi.
const POLL_DISABLED_KEY = 'telegram_poll_disabled_proxy_v1';
let _pollingDisabled = false;

function readPollingDisabledFlag() {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(POLL_DISABLED_KEY) === '1';
  } catch {
    return false;
  }
}

function disableBotPolling(persist = true) {
  _pollingDisabled = true;
  if (!persist) return;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(POLL_DISABLED_KEY, '1');
  } catch {
    /* ignore */
  }
}

/**
 * getUpdates polling hozir ishlashi mumkinmi? (token bor va Telegram rad etmagan)
 */
export function isBotPollingEnabled() {
  if (_pollingDisabled) return false;
  if (readPollingDisabledFlag()) {
    _pollingDisabled = true;
    return false;
  }
  return true;
}

/**
 * Supabase'dan klinika ma'lumotlarini olish
 */
async function fetchClinicInfo(clinicId) {
  if (!clinicId) return null;
  const headers = await userRestHeaders();
  if (!headers) return null;
  let columns = [...CLINIC_PUBLIC_COLUMNS];
  try {
    for (let attempt = 0; attempt < 6 && columns.length; attempt++) {
      const url = `${SUPABASE_URL}/rest/v1/clinics?select=${columns.join(',')}&id=eq.${encodeURIComponent(clinicId)}&limit=1`;
      const res = await fetch(url, { headers });
      if (res.ok) {
        const rows = await res.json();
        return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
      }
      let body = null;
      try { body = await res.json(); } catch { body = null; }
      const next = selectWithoutMissingColumn(columns, body);
      if (!next) return null;
      columns = next;
    }
    return null;
  } catch (e) {
    return null;
  }
}

/**
 * /start bosganida klinikaga tegishli chiroyli xabar
 */
function buildStartWelcomeMessage(firstName, clinicInfo) {
  const name = firstName ? ` <b>${firstName}</b>` : '';
  const clinicName = displayBrandName(clinicInfo?.name || clinicInfo?.clinic_name || '');
  const phone = clinicInfo?.phone || clinicInfo?.contact_phone || '';
  const address = clinicInfo?.address || clinicInfo?.location || '';
  const workHours = clinicInfo?.work_hours || translate('remaining.telegram.defaultHours');
  const website = clinicInfo?.website || '';

  let msg = translate('remaining.telegram.welcome', { name });
  msg += translate('remaining.telegram.connected', { clinic: clinicName });
  msg += `━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `${translate('remaining.telegram.aboutClinic')}`;
  if (address) msg += translate('remaining.telegram.addressLine', { address });
  if (phone) msg += translate('remaining.telegram.phoneLine', { phone });
  if (workHours) msg += translate('remaining.telegram.hoursLine', { hours: workHours });
  if (website) msg += translate('remaining.telegram.websiteLine', { website });
  msg += `━━━━━━━━━━━━━━━━━━━━\n\n`;
  msg += `${translate('remaining.telegram.botFeatures')}`;
  msg += `${translate('remaining.telegram.featureTwoHour')}`;
  msg += `${translate('remaining.telegram.featureMorning')}`;
  msg += `${translate('remaining.telegram.featureConfirm')}`;
  msg += `━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `${translate('remaining.telegram.linkedNote')}`;
  msg += translate('remaining.telegram.healthWish');

  return msg;
}

/**
 * Bot'ga kelgan yangi xabarlarni tekshirish (getUpdates polling)
 * /start xabarini tutib, klinika ma'lumotlari bilan javob beradi
 */
export async function pollBotUpdates(clinicId) {
  // Token yo'q yoki avval 401 qaytgan bo'lsa — so'rov umuman yuborilmaydi
  if (!isBotPollingEnabled()) return;
  try {
    const res = await fetch(`${TG_PROXY}?action=telegram-updates&offset=${_lastUpdateId + 1}`, { credentials: 'same-origin' });
    if (!res.ok) {
      if (res.status === 403 || res.status === 404) disableBotPolling(false);
      return;
    }
    const proxied = await res.json();
    if (proxied && proxied.ok === false) {
      const st = proxied.telegram_status;
      if (st === 401 || st === 403 || st === 404) disableBotPolling(true);
      else if (st === 409) disableBotPolling(false);
      return;
    }
    const data = {
      ok: true,
      result: (proxied?.updates || []).map((u) => (u.chat_id != null
        ? { update_id: u.update_id, message: { text: u.text, chat: { id: u.chat_id, first_name: u.first_name }, from: { first_name: u.first_name } } }
        : { update_id: u.update_id })),
    };
    if (!data.ok || !Array.isArray(data.result) || data.result.length === 0) return;

    // Klinika ma'lumotlarini olish
    const clinicInfo = await fetchClinicInfo(clinicId);

    for (const update of data.result) {
      // Oxirgi update ID ni yangilaymiz
      if (update.update_id > _lastUpdateId) {
        _lastUpdateId = update.update_id;
      }

      // Faqat /start yoki /start?<patient_id> xabarlarini qayta ishlaymiz
      const msg = update.message;
      if (!msg || !msg.text) continue;

      const text = String(msg.text).trim();
      const chatId = msg.chat?.id;
      const firstName = msg.from?.first_name || msg.chat?.first_name || '';

      if (!chatId) continue;

      // /start ni ushlaymiz (prefixlar bilan ham: /start XXXX)
      if (text.startsWith('/start')) {
        // Klinikaga tegishli xush kelibsiz xabar
        const welcomeText = buildStartWelcomeMessage(firstName, clinicInfo);
        await sendTelegramMessage(String(chatId), welcomeText);

        console.log(`[ReminderService] 👋 /start handled for chatId=${chatId}, name=${firstName}`);
      }
    }
  } catch (e) {
    console.warn('[ReminderService] pollBotUpdates error:', e);
  }
}



/**
 * Toshkent vaqtini hisoblash
 */
export function getTashkentNow() {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utcMs + TASHKENT_OFFSET * 3600000);
}

export function getTashkentHHMM() {
  const t = getTashkentNow();
  return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
}

export function getTashkentDate() {
  const t = getTashkentNow();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

/**
 * Supabase'dan bemor ma'lumotlarini olish
 * telegram_chat_id ham tekshiriladi (notes ichida encoded bo'lishi mumkin)
 */
export function decodeTechDataFromNotes(notes) {
  if (!notes) return {};
  const match = String(notes).match(/\[TECH_DATA\]([\s\S]*?)\[END_TECH\]/);
  if (!match) return {};
  try {
    return JSON.parse(match[1]) || {};
  } catch {
    return {};
  }
}

export function getPatientTelegramChatId(patient) {
  if (!patient) return null;
  // Directly in field
  if (patient.telegram_chat_id) return String(patient.telegram_chat_id);
  // Encoded in notes
  const tech = decodeTechDataFromNotes(patient.notes);
  if (tech.telegram_chat_id) return String(tech.telegram_chat_id);
  return null;
}

/**
 * Supabase'dan bugungi va kelajakdagi qabullarni olish
 */
export async function fetchUpcomingAppointments() {
  try {
    await assertClinicNotExpired();
  } catch (error) {
    if (error?.code === 402) return [];
    throw error;
  }
  const today = getTashkentDate();
  const headers = await userRestHeaders();
  if (!headers) return [];

  try {
    const url = `${SUPABASE_URL}/rest/v1/appointments?select=*&date=gte.${today}&status=in.(Scheduled,scheduled,Confirmed,confirmed)&order=date.asc,time.asc&limit=500`;
    const res = await fetch(url, { headers });
    if (!res.ok) return [];
    const rows = await res.json();
    return Array.isArray(rows) ? rows : [];
  } catch (e) {
    console.error('[ReminderService] fetchUpcomingAppointments error:', e);
    return [];
  }
}

/**
 * Bemorni ID bo'yicha olish
 */
export async function fetchPatientById(patientId) {
  if (!patientId) return null;
  try {
    await assertClinicNotExpired();
  } catch (error) {
    if (error?.code === 402) return null;
    throw error;
  }
  const headers = await userRestHeaders();
  if (!headers) return null;

  try {
    const url = `${SUPABASE_URL}/rest/v1/patients?select=*&id=eq.${encodeURIComponent(patientId)}&limit=1`;
    const res = await fetch(url, { headers });
    if (!res.ok) return null;
    const rows = await res.json();
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
  } catch (e) {
    console.error('[ReminderService] fetchPatientById error:', e);
    return null;
  }
}

/**
 * Appointment'ni yangilash (eslatma flag'larini qo'yish uchun)
 */
export async function updateAppointmentField(appointmentId, fields) {
  if (!appointmentId) return false;
  const headers = await userRestHeaders({
    'Content-Type': 'application/json',
    Prefer: 'return=minimal',
  });
  if (!headers) return false;

  try {
    const url = `${SUPABASE_URL}/rest/v1/appointments?id=eq.${encodeURIComponent(appointmentId)}`;
    const res = await fetch(url, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(fields),
    });
    return res.ok;
  } catch (e) {
    console.error('[ReminderService] updateAppointmentField error:', e);
    return false;
  }
}

/**
 * Telegram'ga xabar yuborish
 */
export async function sendTelegramMessage(chatId, text, replyMarkup = null) {
  if (!chatId || !text) return null;

  try {
    const body = {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
    };
    if (replyMarkup) {
      body.reply_markup = replyMarkup;
    }

    const res = await fetch(`${TG_PROXY}?action=telegram-send`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (data.ok) return data.message_id ?? true;
    if (res.status === 401) disableBotPolling(true);
    console.warn('[ReminderService] Telegram sendMessage failed:', data);
    return null;
  } catch (e) {
    console.error('[ReminderService] sendTelegramMessage error:', e);
    return null;
  }
}

/**
 * Sanani o'zbek tilida chiroyli formatlash (masalan: 29-iyun, dushanba)
 */
function formatDateUz(dateStr) {
  if (!dateStr) return '';
  try {
    const cleanDate = String(dateStr).split('T')[0];
    const [year, month, day] = cleanDate.split('-').map(Number);
    if (!year || !month || !day) return dateStr;

    const d = new Date(year, month - 1, day);
    const dayOfWeek = d.getDay(); // 0: Sunday, 1: Monday...
    const monthName = translate(`remaining.telegram.month${month}`) || '';
    const weekdayName = translate(`remaining.telegram.weekday${dayOfWeek}`) || '';

    return translate('remaining.telegram.dateFormat', { day, month: monthName, weekday: weekdayName });
  } catch (e) {
    console.error('formatDateUz error:', e);
    return dateStr;
  }
}

/**
 * 2 soat oldingi tasdiqlash xabari matni
 */
function build2HourReminderText(appointment, clinicName) {
  const date = appointment.date || '';
  const time = appointment.time || '';
  const doctor = appointment.doctor_name || translate('remaining.telegram.defaultDoctor');
  const patient = appointment.patient_name || translate('remaining.telegram.defaultPatient');

  const dateUz = formatDateUz(date);

  return (
    translate('remaining.telegram.twoHourTitle') +
    translate('remaining.telegram.helloPatient', { patient }) +
    translate('remaining.telegram.dateLine', { date: dateUz }) +
    translate('remaining.telegram.timeLine', { time }) +
    translate('remaining.telegram.doctorLine', { doctor }) +
    translate('remaining.telegram.clinicLine', { clinic: clinicName || translate('remaining.telegram.defaultClinic') }) +
    translate('remaining.telegram.confirmAsk')
  );
}

/**
 * Ertalab 07:00 eslatma xabari matni
 */
function buildMorningReminderText(appointment, clinicName) {
  const date = appointment.date || '';
  const time = appointment.time || '';
  const doctor = appointment.doctor_name || translate('remaining.telegram.defaultDoctor');
  const patient = appointment.patient_name || translate('remaining.telegram.defaultPatient');

  const dateUz = formatDateUz(date);

  return (
    translate('remaining.telegram.morningTitle') +
    translate('remaining.telegram.helloPatient', { patient }) +
    translate('remaining.telegram.morningHasVisit') +
    translate('remaining.telegram.dateLine', { date: dateUz }) +
    translate('remaining.telegram.timeLine', { time }) +
    translate('remaining.telegram.doctorLine', { doctor }) +
    translate('remaining.telegram.clinicLine', { clinic: clinicName || translate('remaining.telegram.defaultClinic') }) +
    translate('remaining.telegram.comeOnTime') +
    translate('remaining.telegram.callClinic')
  );
}

/**
 * Test xabari matni
 */
function buildTestReminderText(appointment, clinicName, now) {
  const time = appointment?.time || '--:--';
  const date = appointment?.date || '';
  const doctor = appointment?.doctor_name || translate('remaining.telegram.defaultDoctor');
  const patient = appointment?.patient_name || translate('remaining.telegram.defaultPatient');

  const dateUz = formatDateUz(date);

  if (!date) {
    return (
      translate('remaining.telegram.testTitle') +
      translate('remaining.telegram.helloPatient', { patient }) +
      translate('remaining.telegram.testBody') +
      translate('remaining.telegram.testWorking') +
      translate('remaining.telegram.tashkentTime', { now })
    );
  }

  return (
    translate('remaining.telegram.testVisitTitle') +
    translate('remaining.telegram.helloPatient', { patient }) +
    translate('remaining.telegram.dateLine', { date: dateUz }) +
    translate('remaining.telegram.timeLine', { time }) +
    translate('remaining.telegram.doctorLine', { doctor }) +
    translate('remaining.telegram.clinicLine', { clinic: clinicName || translate('remaining.telegram.defaultClinic') }) +
    translate('remaining.telegram.testVisitNote')
  );
}

/**
 * 2 SOAT OLDINGI REMINDER CHECK
 * Har daqiqada chaqiriladi.
 */
export async function check2HourReminders(clinicId) {
  const now = getTashkentNow();
  const todayDate = getTashkentDate();
  const target2H = new Date(now.getTime() + 2 * 3600 * 1000);
  const target2HStr = `${String(target2H.getHours()).padStart(2, '0')}:${String(target2H.getMinutes()).padStart(2, '0')}`;

  const headers = await userRestHeaders();
  if (!headers) return;

  try {
    // 2 soatdan keyin bo'ladigan qabullarni topish
    let url = `${SUPABASE_URL}/rest/v1/appointments?select=*&date=eq.${todayDate}&time=eq.${encodeURIComponent(target2HStr)}&status=in.(Scheduled,scheduled,Confirmed,confirmed)&limit=50`;
    if (clinicId) url += `&clinic_id=eq.${encodeURIComponent(clinicId)}`;

    const res = await fetch(url, { headers });
    if (!res.ok) return;
    const appointments = await res.json();
    if (!Array.isArray(appointments)) return;

    for (const app of appointments) {
      // pre_reminder_sent tekshirish
      if (app.pre_reminder_sent === true || app.pre_reminder_sent === 'true') continue;

      const patient = await fetchPatientById(app.patient_id);
      const chatId = getPatientTelegramChatId(patient);
      if (!chatId) {
        // Telegram ulanmagan — flagni qo'yamiz
        await updateAppointmentField(app.id, { pre_reminder_sent: true });
        continue;
      }

      // Klinika nomini olish
      const clinicName = patient?.clinic_name || app.clinic_name || translate('remaining.telegram.defaultClinic');

      // Xabar yuborish
      const text = build2HourReminderText(app, clinicName);
      const replyMarkup = {
        inline_keyboard: [
          [{ text: translate('remaining.telegram.btnConfirm'), callback_data: `appt:confirm:${app.id}` }],
          [{ text: translate('remaining.telegram.btnDecline'), callback_data: `appt:decline:${app.id}` }],
        ],
      };

      const msgId = await sendTelegramMessage(chatId, text, replyMarkup);
      if (msgId) {
        await updateAppointmentField(app.id, {
          pre_reminder_sent: true,
          confirmation_status: 'pending',
          confirmation_sent_at: new Date().toISOString(),
        });
        console.log(`[ReminderService] ✅ 2H reminder sent to ${patient?.full_name} (${chatId}) for ${app.date} ${app.time}`);
      }
    }
  } catch (e) {
    console.error('[ReminderService] check2HourReminders error:', e);
  }
}

/**
 * ERTALAB 07:00 MORNING REMINDER CHECK
 * Har daqiqada chaqiriladi — faqat 07:00 da ishlaydi.
 */
export async function checkMorningReminders(clinicId) {
  const now = getTashkentNow();
  const h = now.getHours();
  const m = now.getMinutes();

  // Faqat 07:00 da ishlaydi (07:00 - 07:01)
  if (h !== 7 || m > 1) return;

  const todayDate = getTashkentDate();
  const headers = await userRestHeaders();
  if (!headers) return;

  try {
    let url = `${SUPABASE_URL}/rest/v1/appointments?select=*&date=eq.${todayDate}&status=in.(Scheduled,scheduled,Confirmed,confirmed)&morning_reminder_sent=neq.true&limit=200`;
    if (clinicId) url += `&clinic_id=eq.${encodeURIComponent(clinicId)}`;

    const res = await fetch(url, { headers });
    if (!res.ok) return;
    const appointments = await res.json();
    if (!Array.isArray(appointments)) return;

    for (const app of appointments) {
      if (app.morning_reminder_sent === true || app.morning_reminder_sent === 'true') continue;

      const patient = await fetchPatientById(app.patient_id);
      const chatId = getPatientTelegramChatId(patient);
      if (!chatId) {
        await updateAppointmentField(app.id, { morning_reminder_sent: true });
        continue;
      }

      const clinicName = patient?.clinic_name || app.clinic_name || translate('remaining.telegram.defaultClinic');
      const text = buildMorningReminderText(app, clinicName);
      const sent = await sendTelegramMessage(chatId, text);

      if (sent) {
        await updateAppointmentField(app.id, { morning_reminder_sent: true });
        console.log(`[ReminderService] 🌅 Morning reminder sent to ${patient?.full_name} (${chatId})`);
      }
    }
  } catch (e) {
    console.error('[ReminderService] checkMorningReminders error:', e);
  }
}

/**
 * PATIENT UCHUN TEST ESLATMA YUBORISH
 * PatientProfile'dagi "Test qilish" tugmasidan chaqiriladi.
 */
export async function sendTestReminderForPatient(patientId) {
  if (!patientId) return { success: false, message: translate('remaining.telegram.patientIdRequired') };

  const patient = await fetchPatientById(patientId);
  if (!patient) return { success: false, message: translate('patientProfile.mobile.patientNotFound') };

  const chatId = getPatientTelegramChatId(patient);
  if (!chatId) {
    return {
      success: false,
      message: translate('remaining.telegram.patientNotLinked', { name: patient.full_name }),
    };
  }

  const todayDate = getTashkentDate();
  const headers = await userRestHeaders();

  // Kelajakdagi qabulini topish
  let app = null;
  try {
    const url = `${SUPABASE_URL}/rest/v1/appointments?select=*&patient_id=eq.${encodeURIComponent(patientId)}&date=gte.${todayDate}&status=in.(Scheduled,scheduled,Confirmed,confirmed)&order=date.asc,time.asc&limit=5`;
    const res = headers ? await fetch(url, { headers }) : null;
    if (res?.ok) {
      const rows = await res.json();
      if (Array.isArray(rows) && rows.length > 0) {
        app = rows[0];
      }
    }
  } catch (e) {
    console.error('[ReminderService] fetchUpcoming error:', e);
  }

  // Agar qabul topilmasa, test uchun mock qabul yaratamiz
  const isMock = !app;
  if (isMock) {
    app = {
      id: 'test-mock-appt-id',
      date: todayDate,
      time: '14:30',
      doctor_name: 'Dr. Shahobiddin',
      patient_name: patient.full_name,
    };
  }

  const clinicName = patient?.clinic_name || translate('remaining.telegram.defaultClinic');
  
  // Real 2-soatlik eslatma matni formatini ishlatamiz
  const text = (
    translate('remaining.telegram.testMode') +
    build2HourReminderText(app, clinicName)
  );
  
  // Doim tasdiqlash tugmalari bilan yuboramiz
  const replyMarkup = {
    inline_keyboard: [
      [{ text: translate('remaining.telegram.btnConfirm'), callback_data: `appt:confirm:${app.id}` }],
      [{ text: translate('remaining.telegram.btnDecline'), callback_data: `appt:decline:${app.id}` }],
    ],
  };

  const msgId = await sendTelegramMessage(chatId, text, replyMarkup);
  if (msgId) {
    return {
      success: true,
      message: isMock
        ? translate('remaining.telegram.testSentMock')
        : translate('remaining.telegram.testSentReal', { date: app.date, time: app.time }),
      chat_id: chatId,
      patient_name: patient.full_name,
    };
  }

  return {
    success: false,
    message: translate('remaining.telegram.sendFailed', { chatId }),
  };
}
