import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { formatClinicMoney, formatMoneyDigits } from './currencyLabel';
import { canonicalPhone } from './phoneNumber.js';
import { translate } from './appTranslate.js';
import {
  formatClinicDate,
  formatClinicDateTime,
  formatClinicDateWithWeekday,
  displayDoctorName,
} from './clinicTime.js';

export { displayDoctorName };
export { applyPhoneMask, readPhoneMaskChange } from './phoneInput.js';

/**
 * Utility function to merge Tailwind CSS classes
 * 
 * Combines clsx for conditional classes and tailwind-merge for deduplication.
 * 
 * @param {...(string|Object|Array)} inputs - Class values to merge
 * @returns {string} Merged class string
 * @example
 * cn('px-4', 'py-2', { 'bg-blue-500': true, 'text-white': true })
 * // => 'px-4 py-2 bg-blue-500 text-white'
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/**
 * Check if the application is running inside an iframe
 * 
 * @returns {boolean} True if running in iframe
 */
export const isIframe = typeof window !== 'undefined' && window.self !== window.top;

/**
 * Format number as currency (Uzbek so'm)
 * 
 * @param {number} amount - Amount to format
 * @returns {string} Formatted currency string
 * @example
 * formatCurrency(1500000) // => "1 500 000 so'm"
 */
/** Digits grouped with a regular space: 5000000 → "5 000 000". */
export function formatMoneyAmount(amount) {
  const grouped = formatMoneyDigits(amount);
  return grouped == null ? '—' : grouped;
}

/**
 * One clinic money format, on every screen: "5 000 000 so'm".
 * The separator is a normal space, and there is a space before so'm.
 * A duplicated suffix such as "so'muzs" is collapsed to a single "so'm".
 */
export function uiLanguage() {
  try {
    return (typeof localStorage !== 'undefined' && localStorage.getItem('app_language')) || 'uz';
  } catch {
    return 'uz';
  }
}

export function currencySuffix(language = uiLanguage()) {
  if (language === 'ru') return 'сум';
  if (language === 'en') return 'UZS';
  return "so'm"; // i18n-allow: currency suffix
}

export function formatCurrency(amount, currency) {
  return formatClinicMoney(amount, currency ?? currencySuffix());
}

/**
 * Format date to Uzbek locale string
 * 
 * @param {string|Date} date - Date to format
 * @param {Object} options - Intl.DateTimeFormat options
 * @returns {string} Formatted date string
 */
export function formatDate(date) {
  if (!date) return '—';
  return formatClinicDate(date);
}

const UZ_MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const UZ_WEEKDAYS = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];

const RU_MONTHS = ['Января', 'Февраля', 'Марта', 'Апреля', 'Мая', 'Июня', 'Июля', 'Августа', 'Сентября', 'Октября', 'Ноября', 'Декабря'];
const RU_WEEKDAYS = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];

const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const EN_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Format full date with localized month name and weekday
 * Guarantees 100% clean formatting without ICU / M08 bugs on all browsers
 */
export function formatDateWithWeekday(date, lang = 'uz') {
  if (!date) return '';
  const formatted = formatClinicDateWithWeekday(date, lang);
  return formatted || String(date || '');
}

/**
 * Format service status label into current language
 * Converts raw statuses ('planned', 'completed', 'in_progress', etc.) to localized user-friendly strings.
 */
export function getServiceStatusLabel(status, lang = 'uz') {
  const s = String(status || '').toLowerCase().trim();
  if (s === 'completed' || s === 'bajarildi' || s === 'zaversheno' || s === 'bajarilgan' || s === 'done' || s === 'paid') { // i18n-allow: stored status alias
    return translate('common.completed', undefined, lang);
  }
  if (s === 'in_progress' || s === 'jarayonda' || s === 'v_processe' || s === 'progress') { // i18n-allow: stored status alias
    return translate('dashboard.statusInProgress', undefined, lang);
  }
  if (s === 'cancelled' || s === 'bekor_qilindi' || s === 'otmeneno') { // i18n-allow: stored status alias
    return translate('common.cancelled', undefined, lang);
  }
  return translate('appointments.scheduled', undefined, lang);
}

/**
 * Format treatment plan name or category
 */
export function getTreatmentTypeLabel(typeOrCategory, lang = 'uz') {
  if (!typeOrCategory) return translate('patients.wizard.treatmentPlan', undefined, lang);
  const str = String(typeOrCategory).trim();
  const lower = str.toLowerCase();
  if (lower === 'treatment' || lower === 'davolash' || lower === 'лечение') { // i18n-allow: stored catalog alias
    return translate('appointments.actionTreat', undefined, lang);
  }
  if (
    lower === 'treatment plan'
    || lower === 'davolash rejasi' // i18n-allow: stored catalog alias
    || lower === 'план лечения'
    || lower === 'план лечения'
  ) {
    return translate('patients.wizard.treatmentPlan', undefined, lang);
  }
  if (lower === 'consultation' || lower === 'maslahat') { // i18n-allow: stored catalog alias
    return translate('appointments.defaultService', undefined, lang);
  }
  if (lower === 'filling' || lower === 'plomba' || lower === 'plombirovanie') { // i18n-allow: stored catalog alias
    return translate('toothChart.legend.plomba', undefined, lang);
  }
  if (lower === 'cleaning' || lower === 'tozalash' || lower === 'chiska') { // i18n-allow: stored catalog alias
    return translate('remaining.lib.cleaning', undefined, lang);
  }
  if (lower === 'implant' || lower === 'implantatsiya') { // i18n-allow: stored catalog alias
    return translate('patientTreatments.departments.implant', undefined, lang);
  }
  if (lower === 'orthodontics' || lower === 'ortodontiya' || lower === 'breket') { // i18n-allow: stored catalog alias
    return translate('patientTreatments.departments.orthodontics', undefined, lang);
  }
  return str;
}

/**
 * Format service category label
 */
export function getServiceCategoryLabel(category, lang = 'uz') {
  if (!category) return translate('remaining.lib.fillingTreatment', undefined, lang);
  const str = String(category).trim();
  const lower = str.toLowerCase();
  if (lower === 'filling' || lower === 'plomba') { // i18n-allow: stored catalog alias
    return translate('remaining.lib.fillingTreatment', undefined, lang);
  }
  if (lower === 'cleaning' || lower === 'tozalash' || lower === 'chiska') { // i18n-allow: stored catalog alias
    return translate('remaining.lib.cleaningHygiene', undefined, lang);
  }
  if (lower === 'terapiya' || lower === 'therapy') { // i18n-allow: stored catalog alias
    return translate('remaining.lib.therapy', undefined, lang);
  }
  if (lower === 'implant' || lower === 'implantologiya') { // i18n-allow: stored catalog alias
    return translate('remaining.lib.implantology', undefined, lang);
  }
  if (lower === 'ortodontiya' || lower === 'orthodontics') { // i18n-allow: stored catalog alias
    return translate('patientTreatments.departments.orthodontics', undefined, lang);
  }
  if (lower === 'protez' || lower === 'prosthetics' || lower === 'ortopediya') { // i18n-allow: stored catalog alias
    return translate('remaining.lib.prosthetics', undefined, lang);
  }
  return str;
}

/**
 * Format date and time to Uzbek locale string
 * 
 * @param {string|Date} date - Date to format
 * @returns {string} Formatted date and time string
 */
export function formatDateTime(date) {
  if (!date) return '—';
  return formatClinicDateTime(date);
}

/**
 * Truncate text with ellipsis
 * 
 * @param {string} text - Text to truncate
 * @param {number} maxLength - Maximum length
 * @returns {string} Truncated text
 */
export function truncateText(text, maxLength = 50) {
  if (!text || text.length <= maxLength) return text;
  return text.slice(0, maxLength).trim() + '...';
}

/**
 * Generate unique ID
 * 
 * @returns {string} Unique identifier
 */
export function generateId() {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

export function debounce(func, wait = 300) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

/**
 * Format a stored phone number for display.
 * Input:  "998901234567" | "+998901234567" | "901234567"
 * Output: "+998 90 123 45 67"
 *
 * @param {string} phone - Raw phone string
 * @returns {string} Prettily formatted phone or original if unrecognised
 */
/**
 * One display format for every list: "+998 94 347 47 37" (spaces, never hyphens).
 * Empty input is an em dash. An unrecognised number is returned trimmed.
 */
export function formatPhone(phone) {
  if (phone == null || String(phone).trim() === '') return '—';
  const formatted = canonicalPhone(phone);
  return formatted || '—';
}

function preserveTypedCase(name) {
  const trimmed = String(name || '').replace(/[ \t]+/g, ' ').trim();
  if (!trimmed) return '';
  const first = trimmed.charAt(0);
  const lower = first.toLocaleLowerCase('uz-UZ');
  if (first === lower && first !== first.toLocaleUpperCase('uz-UZ')) {
    return first.toLocaleUpperCase('uz-UZ') + trimmed.slice(1);
  }
  return trimmed;
}

/** Trim spaces. Capitalize only a lowercase first letter. "QA" stays "QA". */
export function capitalizeName(name) {
  return preserveTypedCase(name);
}

export function capitalizeAsYouType(val) {
  if (!val) return '';
  const cleaned = String(val).replace(/[ \t]{2,}/g, ' ');
  if (!cleaned.trim()) return cleaned;
  const leading = cleaned.match(/^\s*/)?.[0] || '';
  // Keep the space the user just typed ("Test " -> "Test 2910"); onBlur/save still trims.
  const trailing = /[ \t]$/.test(cleaned) ? ' ' : '';
  return leading + preserveTypedCase(cleaned) + trailing;
}

export function validateAddress(address) {
  if (!address) return true;
  const trimmed = address.trim();
  if (trimmed === '') return true;
  
  if (/^\d+$/.test(trimmed)) return false; // purely numbers
  if (trimmed.length < 5) return false;    // too short
  if (!/[a-zA-Zа-яА-ЯўЎқҚғҒҳҲ]/.test(trimmed)) return false; // no letters
  
  // Must contain at least one space to indicate city/street/district, or match common cities
  const commonCities = /^(toshkent|samarqand|buxoro|xorazm|andijon|fargona|namangan|jizzax|sirdaryo|surxondaryo|qashqadaryo|navoiy|nukus|qoraqalpog|tashkent)/i;
  if (!trimmed.includes(' ') && !commonCities.test(trimmed)) {
    return false;
  }
  
  return true;
}

/**
 * Resolves the doctor ID for a patient based on:
 * 1. Logged in user if doctor
 * 2. Patient's main_treatment_provider / doctor_id / assigned_doctor / doctor / doctor_name / created_by_id
 * 3. Patient's treatment plans (plan.doctor_id / plan.doctor_name / plan.doctor)
 * 4. Matches name strings to actual doctor objects in doctors list if doctor is stored by name.
 *
 * @param {Object} patient - Patient object
 * @param {Array} plans - Array of treatment plans
 * @param {Array} doctorsList - Array of doctor user objects
 * @param {Object} currentUser - Current authenticated user
 * @param {boolean} isDoctorUser - Whether current user is a doctor
 * @returns {string} Matching doctor ID or empty string
 */
export function resolveDoctorId(patient, plans = [], doctorsList = [], currentUser = null, isDoctorUser = false) {
  if (isDoctorUser && currentUser?.id) return String(currentUser.id);
  if (!patient && (!plans || plans.length === 0)) return '';

  const docList = Array.isArray(doctorsList) ? doctorsList : [];

  const matchDoctor = (ref) => {
    if (!ref) return '';
    const sRef = String(ref).trim();
    if (!sRef) return '';

    // 1. Match by exact ID
    const byId = docList.find(d => String(d.id) === sRef);
    if (byId) return String(byId.id);

    // 2. Match by exact Name or Full Name
    const sLower = sRef.toLowerCase();
    const byName = docList.find(d => 
      (d.name && d.name.trim().toLowerCase() === sLower) ||
      (d.full_name && d.full_name.trim().toLowerCase() === sLower)
    );
    if (byName) return String(byName.id);

    // 3. Match by prefix-stripped name (e.g. "Dr. Jamshid" -> "Jamshid")
    const cleanRef = sLower.replace(/^(dr\.?|shifokor|doktor|dr)\s+/i, '').trim();
    if (cleanRef.length >= 3) {
      const byPartial = docList.find(d => {
        const dName = (d.name || d.full_name || '').toLowerCase().replace(/^(dr\.?|shifokor|doktor|dr)\s+/i, '').trim();
        return dName === cleanRef || dName.includes(cleanRef) || cleanRef.includes(dName);
      });
      if (byPartial) return String(byPartial.id);
    }

    return sRef;
  };

  // 1. Check patient's direct doctor fields
  const pRefs = [
    patient?.main_treatment_provider,
    patient?.doctor_id,
    patient?.assigned_doctor,
    patient?.doctor,
    patient?.doctor_name,
    patient?.created_by_id
  ];
  for (const ref of pRefs) {
    if (ref) {
      const matched = matchDoctor(ref);
      if (matched && docList.some(d => String(d.id) === String(matched))) {
        return matched;
      }
    }
  }

  // 2. Check patient's treatment plans
  if (Array.isArray(plans) && plans.length > 0) {
    for (const pl of plans) {
      const plRefs = [pl.doctor_id, pl.doctor_name, pl.doctor];
      for (const ref of plRefs) {
        if (ref) {
          const matched = matchDoctor(ref);
          if (matched && docList.some(d => String(d.id) === String(matched))) {
            return matched;
          }
        }
      }
    }
  }

  // 3. Fallback: if patient had any non-empty doctor reference that resolves to anything
  for (const ref of pRefs) {
    if (ref) {
      const matched = matchDoctor(ref);
      if (matched) return matched;
    }
  }

  return '';
}

export default cn;


/** Foydalanuvchi ismi: "Demo ..." qoldiq nomlar o'rniga rol nomi (ism o'ylab topilmaydi). */
export function isDemoName(name) {
  return /^demo(\s|$)/i.test(String(name || '').trim());
}
export function displayUserName(user, fallback = translate('remaining.lib.userFallback')) {
  const n = String(user?.full_name || user?.name || '').trim();
  if (n && !isDemoName(n)) return n;
  const role = String(user?.role || '').toLowerCase();
  if (role === 'admin' || role === 'owner') return translate('staff.roles.admin');
  if (role === 'doctor') return translate('common.doctor');
  return fallback;
}
