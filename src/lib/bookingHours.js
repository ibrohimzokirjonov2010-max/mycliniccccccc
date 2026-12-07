/** Doctor schedule check that does not pull the app formatter, so node tests can import it. */

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function minutes(time) {
  if (!time) return null;
  const [h, m] = String(time).split(':');
  const hour = Number(h);
  const min = Number(m || 0);
  if (!Number.isFinite(hour)) return null;
  return hour * 60 + (Number.isFinite(min) ? min : 0);
}

/** workingHours may be an object or a JSON string stored on the user row. */
export function parseWorkingHours(workingHours) {
  if (!workingHours) return null;
  if (typeof workingHours === 'string') {
    const text = workingHours.trim();
    if (!text || text === 'null') return null;
    try {
      const parsed = JSON.parse(text);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  if (typeof workingHours === 'object' && !Array.isArray(workingHours)) return workingHours;
  return null;
}

function dayRow(workingHours, jsDay) {
  const hours = parseWorkingHours(workingHours);
  if (!hours) return null;
  return hours[jsDay] || hours[String(jsDay)] || hours[DAY_NAMES[jsDay]] || null;
}

export function bookingTimeWarning(workingHours, dateStr, timeStr) {
  if (!dateStr) return '';
  const hours = parseWorkingHours(workingHours);
  const day = new Date(`${String(dateStr).slice(0, 10)}T12:00:00`).getDay();
  const row = dayRow(hours, day);
  const hasSchedule = !!(hours && Object.keys(hours).length > 0);
  const known = row ? ('active' in row ? !!row.active : ('isOpen' in row ? !!row.isOpen : !!(row.start || row.end))) : null;
  if (known === false || (known == null && hasSchedule && (day === 0 || day === 6))) {
    return 'Shifokor bu kuni dam oladi. Boshqa kunni tanlang.';
  }
  if (!timeStr || !row?.start || !row?.end) return '';
  const slot = minutes(timeStr);
  const start = minutes(row.start);
  const end = minutes(row.end);
  if (slot == null || start == null || end == null) return '';
  if (slot < start || slot >= end) {
    return `Ish vaqti ${String(row.start).slice(0, 5)}–${String(row.end).slice(0, 5)}. ${String(timeStr).slice(0, 5)} bu oraliqda emas.`;
  }
  return '';
}

/** 'ok' | 'off' | 'outside'. Unknown schedule is 'ok' so clinics without hours keep booking. */
export function scheduleSlotKind(workingHours, dateStr, timeStr) {
  const warning = bookingTimeWarning(workingHours, dateStr, timeStr);
  if (!warning) return 'ok';
  return /dam/.test(warning) ? 'off' : 'outside';
}

export function canBookSlot({ workingHours, date, time, isManager = false, override = false } = {}) {
  const warning = bookingTimeWarning(workingHours, date, time);
  const kind = warning ? (/dam/.test(warning) ? 'off' : 'outside') : 'ok';
  if (!warning) return { ok: true, kind, warning: '' };
  if (isManager && override) return { ok: true, kind, warning, override: true };
  return { ok: false, kind, warning };
}

export const SCHEDULE_OVERRIDE_MARK = '[SCHEDULE_OVERRIDE]';
