/**
 * Appointment wall clock in Asia/Tashkent.
 *
 * The app writes `appointments.date` as YYYY-MM-DD. Postgres stores that
 * timestamptz at 00:00:00+00. The visit clock is `appointments.time` (HH:MM).
 * There is no start_time column; mobile start_time is only the moment a
 * visit is marked in progress.
 *
 * 00:00 UTC is 05:00 the same calendar day in Tashkent. That 05:00 is the
 * offset, not the visit. A real instant at 19:00–23:59 UTC is 00:00–04:59
 * the next morning in Tashkent and keeps that next day.
 */

const OFFSET_RE = /^(Z|[+-]\d{2}:?\d{2})$/i;

function pad(value) {
  return String(value).padStart(2, '0');
}

function explicitClock(timeValue) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(timeValue ?? '').trim());
  if (!match) return '';
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return '';
  return `${pad(hour)}:${pad(minute)}`;
}

function tashkentParts(instant) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tashkent',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const map = {};
  for (const part of fmt.formatToParts(instant)) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  const hour = map.hour === '24' ? '00' : map.hour;
  return { day: `${map.year}-${map.month}-${map.day}`, time: `${hour}:${map.minute}` };
}

function isUtcMidnight(clock, offset) {
  if (!String(clock || '').startsWith('00:00')) return false;
  if (!offset) return false;
  return /^Z$/i.test(offset) || /^\+00:?00$/.test(offset);
}

export function appointmentWall(dateValue, timeValue) {
  const clock = explicitClock(timeValue);
  const raw = String(dateValue ?? '').trim();
  if (!raw) return { day: '', time: clock };
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { day: raw, time: clock };

  const match = raw.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?$/i);
  if (!match) {
    const day = raw.slice(0, 10);
    return { day: /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '', time: clock };
  }

  const offset = match[3] || '';
  if (isUtcMidnight(match[2], offset)) return { day: match[1], time: clock };

  // A clock with no offset is already Asia/Tashkent wall time.
  if (!offset || !OFFSET_RE.test(offset)) {
    return { day: match[1], time: clock || match[2].slice(0, 5) };
  }

  const iso = raw.includes(' ') ? raw.replace(' ', 'T') : raw;
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return { day: match[1], time: clock };
  const parts = tashkentParts(instant);
  return { day: parts.day, time: clock || parts.time };
}
