/**
 * Public-page working hours stay a single text column (`clinics.working_hours`).
 * This module parses legacy sentences into days + clock times and formats them
 * back without a schema change. Calendar booking still reads whole hours.
 */

export const WEEKDAY_IDS = [1, 2, 3, 4, 5, 6, 7];

export const DEFAULT_OPEN_DAYS = [1, 2, 3, 4, 5, 6];
export const DEFAULT_OPEN_TIME = '09:00';
export const DEFAULT_CLOSE_TIME = '18:00';

export const DEFAULT_PUBLIC_HOURS = Object.freeze({
  days: DEFAULT_OPEN_DAYS,
  open: DEFAULT_OPEN_TIME,
  close: DEFAULT_CLOSE_TIME,
});

const DAY_SHORT = {
  uz: { 1: 'Du', 2: 'Se', 3: 'Cho', 4: 'Pa', 5: 'Ju', 6: 'Sha', 7: 'Yak' },
  ru: { 1: 'Пн', 2: 'Вт', 3: 'Ср', 4: 'Чт', 5: 'Пт', 6: 'Сб', 7: 'Вс' },
  en: { 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat', 7: 'Sun' },
};

const EVERY_DAY_LABEL = {
  uz: 'Har kuni',
  ru: 'Каждый день',
  en: 'Every day',
};

/** Longer aliases first so "dushanba" wins over "du". */
const DAY_ALIASES = [
  { id: 1, aliases: ['dushanba', 'понедельник', 'monday', 'пон', 'dush', 'mon', 'пн', 'du'] },
  { id: 2, aliases: ['seshanba', 'вторник', 'tuesday', 'втор', 'sesh', 'tue', 'вт', 'se'] },
  { id: 3, aliases: ['chorshanba', 'среда', 'wednesday', 'chor', 'wed', 'ср', 'cho'] },
  { id: 4, aliases: ['payshanba', 'четверг', 'thursday', 'четв', 'pay', 'thu', 'чт', 'pa'] },
  { id: 5, aliases: ['juma', 'пятница', 'friday', 'пят', 'fri', 'пт', 'ju'] },
  { id: 6, aliases: ['shanba', 'суббота', 'saturday', 'суб', 'shan', 'sat', 'сб', 'sha'] },
  { id: 7, aliases: ['yakshanba', 'воскресенье', 'sunday', 'воск', 'yak', 'sun', 'вс'] },
];

const EVERY_DAY_RE = /\b(har\s*kuni|har\s*kun|каждый\s*день|ежедневно|every\s*day|everyday|daily)\b/i;

const TIME_RANGE_RE = /(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})/;

export function weekdayShortLabels(lang = 'uz') {
  return DAY_SHORT[lang] || DAY_SHORT.uz;
}

export function halfHourTimeOptions() {
  const options = [];
  for (let hour = 0; hour < 24; hour += 1) {
    options.push(`${String(hour).padStart(2, '0')}:00`);
    options.push(`${String(hour).padStart(2, '0')}:30`);
  }
  return options;
}

export function normalizeClock(value, fallback = DEFAULT_OPEN_TIME) {
  const match = /^(\d{1,2})[:.](\d{2})$/.exec(String(value || '').trim());
  if (!match) return fallback;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return fallback;
  if (!Number.isInteger(minute) || minute < 0 || minute > 59) return fallback;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function clockToMinutes(value) {
  const clock = normalizeClock(value, '');
  if (!clock) return null;
  const [hour, minute] = clock.split(':').map(Number);
  return hour * 60 + minute;
}

/** 00:00 as a closing time means midnight at the end of the day. */
export function closeToMinutes(value) {
  const clock = normalizeClock(value, '');
  if (!clock) return null;
  if (clock === '00:00') return 24 * 60;
  return clockToMinutes(clock);
}

export function uniqueSortedDays(days) {
  const set = new Set();
  for (const day of days || []) {
    const id = Number(day);
    if (WEEKDAY_IDS.includes(id)) set.add(id);
  }
  return [...set].sort((a, b) => a - b);
}

export function isValidPublicHours(schedule) {
  const days = uniqueSortedDays(schedule?.days);
  if (days.length === 0) return false;
  const openMin = clockToMinutes(schedule?.open);
  const closeMin = closeToMinutes(schedule?.close);
  if (openMin == null || closeMin == null) return false;
  return closeMin > openMin;
}

function padClock(hour, minute) {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function extractClockRange(text) {
  const match = TIME_RANGE_RE.exec(String(text || ''));
  if (!match) return null;
  const openHour = Number(match[1]);
  const openMin = Number(match[2]);
  const closeHour = Number(match[3]);
  const closeMin = Number(match[4]);
  if (openHour < 0 || openHour > 23 || openMin < 0 || openMin > 59) return null;
  if (closeHour < 0 || closeHour > 24 || closeMin < 0 || closeMin > 59) return null;
  if (closeHour === 24 && closeMin !== 0) return null;
  const open = padClock(openHour, openMin);
  const close = closeHour === 24 ? '00:00' : padClock(closeHour, closeMin);
  return { open, close };
}

function aliasPattern() {
  const tokens = [];
  for (const day of DAY_ALIASES) {
    for (const alias of day.aliases) tokens.push(alias);
  }
  tokens.sort((a, b) => b.length - a.length);
  return tokens.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
}

const ALIAS_RE = new RegExp(`(?:${aliasPattern()})`, 'gi');

function dayIdFromAlias(raw) {
  const token = String(raw || '').toLowerCase();
  for (const day of DAY_ALIASES) {
    if (day.aliases.includes(token)) return day.id;
  }
  return null;
}

function expandRange(fromId, toId) {
  if (!fromId || !toId) return [];
  if (fromId <= toId) {
    const days = [];
    for (let id = fromId; id <= toId; id += 1) days.push(id);
    return days;
  }
  const days = [];
  for (let id = fromId; id <= 7; id += 1) days.push(id);
  for (let id = 1; id <= toId; id += 1) days.push(id);
  return days;
}

function extractDays(text) {
  const source = String(text || '');
  if (!source.trim()) return { days: [], found: false, everyDay: false };
  if (EVERY_DAY_RE.test(source)) {
    return { days: [...WEEKDAY_IDS], found: true, everyDay: true };
  }

  const days = new Set();
  const rangeRe = new RegExp(`(${aliasPattern()})\\s*[-–—]\\s*(${aliasPattern()})`, 'gi');
  let rangeMatch;
  const consumed = [];
  while ((rangeMatch = rangeRe.exec(source))) {
    const fromId = dayIdFromAlias(rangeMatch[1]);
    const toId = dayIdFromAlias(rangeMatch[2]);
    for (const id of expandRange(fromId, toId)) days.add(id);
    consumed.push([rangeMatch.index, rangeMatch.index + rangeMatch[0].length]);
  }

  let leftover = source;
  for (let i = consumed.length - 1; i >= 0; i -= 1) {
    const [start, end] = consumed[i];
    leftover = `${leftover.slice(0, start)} ${leftover.slice(end)}`;
  }

  ALIAS_RE.lastIndex = 0;
  let aliasMatch;
  while ((aliasMatch = ALIAS_RE.exec(leftover))) {
    const id = dayIdFromAlias(aliasMatch[0]);
    if (id) days.add(id);
  }

  const sorted = uniqueSortedDays([...days]);
  return { days: sorted, found: sorted.length > 0, everyDay: sorted.length === 7 };
}

function groupContiguous(days) {
  const groups = [];
  for (const day of days) {
    const last = groups[groups.length - 1];
    if (last && day === last[last.length - 1] + 1) last.push(day);
    else groups.push([day]);
  }
  return groups;
}

/**
 * Canonical public-page sentence. Storage stays Uzbek so existing rows and
 * the public `/p/:slug` page keep the same look (`Du–Sha: 09:00–18:00`).
 */
export function formatPublicWorkingHours(schedule, lang = 'uz') {
  const days = uniqueSortedDays(schedule?.days);
  const open = normalizeClock(schedule?.open, DEFAULT_OPEN_TIME);
  const close = normalizeClock(schedule?.close, DEFAULT_CLOSE_TIME);
  const labels = weekdayShortLabels(lang);
  const dash = '–';

  if (days.length === 0) {
    return `${open}${dash}${close}`;
  }
  if (days.length === 7) {
    return `${EVERY_DAY_LABEL[lang] || EVERY_DAY_LABEL.uz}: ${open}${dash}${close}`;
  }

  const parts = groupContiguous(days).map((group) => {
    if (group.length === 1) return labels[group[0]];
    return `${labels[group[0]]}${dash}${labels[group[group.length - 1]]}`;
  });
  return `${parts.join(', ')}: ${open}${dash}${close}`;
}

const NAMED_DAY_IDS = {
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
  sunday: 7,
};

/** Clinic rows sometimes still store the weekly checkbox object instead of text. */
export function parseWorkingHoursObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const days = [];
  let open = '';
  let close = '';
  for (const [key, row] of Object.entries(value)) {
    if (!row || typeof row !== 'object') continue;
    let id = NAMED_DAY_IDS[String(key).toLowerCase()];
    if (!id) {
      const numeric = Number(key);
      if (numeric === 0) id = 7;
      else if (WEEKDAY_IDS.includes(numeric)) id = numeric;
    }
    if (!id || !row.active) continue;
    days.push(id);
    if (!open && row.start) open = normalizeClock(row.start, DEFAULT_OPEN_TIME);
    if (!close && row.end) close = normalizeClock(row.end, DEFAULT_CLOSE_TIME);
  }
  const sorted = uniqueSortedDays(days);
  if (!sorted.length) return null;
  return {
    days: sorted,
    open: open || DEFAULT_OPEN_TIME,
    close: close || DEFAULT_CLOSE_TIME,
    ok: true,
    empty: false,
    raw: '',
    usedDefaultDays: false,
    usedDefaultTimes: !open || !close,
  };
}

export function parsePublicWorkingHours(text) {
  const fromObject = parseWorkingHoursObject(text);
  if (fromObject) return fromObject;

  const raw = text == null ? '' : String(text);
  const trimmed = raw.trim();
  const empty = {
    days: [...DEFAULT_OPEN_DAYS],
    open: DEFAULT_OPEN_TIME,
    close: DEFAULT_CLOSE_TIME,
    ok: true,
    empty: true,
    raw,
    usedDefaultDays: true,
    usedDefaultTimes: true,
  };

  if (!trimmed) return empty;

  try {
    const clocks = extractClockRange(trimmed);
    const withoutTimes = clocks
      ? trimmed.replace(TIME_RANGE_RE, ' ')
      : trimmed;
    const dayInfo = extractDays(withoutTimes);

    if (!clocks && !dayInfo.found) {
      return {
        days: [...DEFAULT_OPEN_DAYS],
        open: DEFAULT_OPEN_TIME,
        close: DEFAULT_CLOSE_TIME,
        ok: false,
        empty: false,
        raw,
        usedDefaultDays: true,
        usedDefaultTimes: true,
      };
    }

    const days = dayInfo.found ? dayInfo.days : [...DEFAULT_OPEN_DAYS];
    const open = clocks ? clocks.open : DEFAULT_OPEN_TIME;
    const close = clocks ? clocks.close : DEFAULT_CLOSE_TIME;

    return {
      days,
      open,
      close,
      ok: true,
      empty: false,
      raw,
      usedDefaultDays: !dayInfo.found,
      usedDefaultTimes: !clocks,
    };
  } catch {
    return {
      days: [...DEFAULT_OPEN_DAYS],
      open: DEFAULT_OPEN_TIME,
      close: DEFAULT_CLOSE_TIME,
      ok: false,
      empty: false,
      raw,
      usedDefaultDays: true,
      usedDefaultTimes: true,
    };
  }
}

export function scheduleFromClinic(clinic) {
  const parsed = parsePublicWorkingHours(clinic?.working_hours);
  if (!parsed.empty && !parsed.usedDefaultTimes) return parsed;
  if (!parsed.empty && parsed.usedDefaultTimes) {
    const start = clinic?.calendar_start_hour;
    const end = clinic?.calendar_end_hour;
    const hasCalendar = start != null && start !== '' && end != null && end !== '';
    if (!hasCalendar) return parsed;
    const startHour = Number.parseInt(start, 10);
    let endHour = Number.parseInt(end, 10);
    if (!Number.isFinite(startHour) || startHour < 0 || startHour > 23) return parsed;
    if (endHour === 0) endHour = 24;
    if (!Number.isFinite(endHour) || endHour < 1 || endHour > 24 || endHour <= startHour) return parsed;
    return {
      ...parsed,
      open: padClock(startHour, 0),
      close: endHour === 24 ? '00:00' : padClock(endHour, 0),
      usedDefaultTimes: false,
    };
  }

  const start = clinic?.calendar_start_hour;
  const end = clinic?.calendar_end_hour;
  const hasCalendar = start != null && start !== '' && end != null && end !== '';
  if (!hasCalendar) return parsed;

  const startHour = Number.parseInt(start, 10);
  let endHour = Number.parseInt(end, 10);
  if (!Number.isFinite(startHour) || startHour < 0 || startHour > 23) return parsed;
  if (endHour === 0) endHour = 24;
  if (!Number.isFinite(endHour) || endHour < 1 || endHour > 24 || endHour <= startHour) return parsed;

  return {
    ...parsed,
    open: padClock(startHour, 0),
    close: endHour === 24 ? '00:00' : padClock(endHour, 0),
    usedDefaultTimes: false,
  };
}

/** Whole-hour window written to calendar_start_hour / calendar_end_hour. */
export function calendarWindowFromSchedule(schedule) {
  const open = normalizeClock(schedule?.open, DEFAULT_OPEN_TIME);
  const close = normalizeClock(schedule?.close, DEFAULT_CLOSE_TIME);
  const start = Number(open.slice(0, 2));
  let end = close === '00:00' ? 24 : Number(close.slice(0, 2));
  if (close !== '00:00' && Number(close.slice(3, 5)) > 0) {
    end = Math.min(24, end + 1);
  }
  if (end <= start) end = Math.min(24, start + 1);
  return { start, end };
}

/** Settings save: keep the chosen weekdays and rewrite the shared clock. */
export function workingHoursForClinicSave({ workingHours, days, startHour, endHour } = {}) {
  const clocked = rewriteWorkingHoursClock(workingHours, startHour, endHour);
  const parsed = parsePublicWorkingHours(clocked);
  const openDays = uniqueSortedDays(days?.length ? days : parsed.days);
  const start = Number.parseInt(startHour, 10);
  let end = Number.parseInt(endHour, 10);
  if (end === 0) end = 24;
  const open = Number.isFinite(start) ? `${String(Math.min(23, Math.max(0, start))).padStart(2, '0')}:00` : parsed.open;
  const close = end === 24 ? '00:00' : `${String(Number.isFinite(end) ? Math.min(23, Math.max(1, end)) : 18).padStart(2, '0')}:00`;
  return formatPublicWorkingHours({
    days: openDays.length ? openDays : DEFAULT_OPEN_DAYS,
    open,
    close,
  });
}

/**
 * When the calendar tab changes whole hours, keep the saved open days and
 * rewrite only the clock. Unusual legacy sentences stay untouched.
 */
export function rewriteWorkingHoursClock(text, startHour, endHour) {
  const start = Number.parseInt(startHour, 10);
  let end = Number.parseInt(endHour, 10);
  if (end === 0) end = 24;
  const open = Number.isFinite(start) ? padClock(Math.min(23, Math.max(0, start)), 0) : DEFAULT_OPEN_TIME;
  const close = end === 24 ? '00:00' : padClock(Number.isFinite(end) ? Math.min(23, Math.max(1, end)) : 18, 0);

  if (text != null && typeof text !== 'string') {
    const parsedObject = parsePublicWorkingHours(text);
    const days = parsedObject.ok && parsedObject.days.length ? parsedObject.days : DEFAULT_OPEN_DAYS;
    return formatPublicWorkingHours({ days, open, close });
  }

  const parsed = parsePublicWorkingHours(text);
  if (parsed.empty) {
    return formatPublicWorkingHours({ days: DEFAULT_OPEN_DAYS, open, close });
  }
  if (!parsed.ok) return String(text);
  return formatPublicWorkingHours({ days: parsed.days, open, close });
}

/** Public page / live preview label. Unusual saved text is shown as-is. */
export function displayPublicWorkingHours(clinic) {
  if (clinic?.working_hours && typeof clinic.working_hours === 'object') {
    return formatPublicWorkingHours(parsePublicWorkingHours(clinic.working_hours));
  }
  const raw = clinic?.working_hours == null ? '' : String(clinic.working_hours).trim();
  if (!raw) {
    const schedule = scheduleFromClinic(clinic);
    return formatPublicWorkingHours(schedule);
  }
  const parsed = parsePublicWorkingHours(raw);
  if (!parsed.ok) return raw;
  return formatPublicWorkingHours(parsed);
}

export function timeSelectOptions(currentValue) {
  const options = halfHourTimeOptions();
  const clock = normalizeClock(currentValue, '');
  if (clock && !options.includes(clock)) options.push(clock);
  return options.sort();
}
