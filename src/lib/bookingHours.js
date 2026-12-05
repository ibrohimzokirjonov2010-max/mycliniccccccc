/** Doctor schedule check that does not pull the app formatter, so node tests can import it. */

function minutes(time) {
  if (!time) return null;
  const [h, m] = String(time).split(':');
  const hour = Number(h);
  const min = Number(m || 0);
  if (!Number.isFinite(hour)) return null;
  return hour * 60 + (Number.isFinite(min) ? min : 0);
}

function dayRow(workingHours, jsDay) {
  if (!workingHours || typeof workingHours !== 'object') return null;
  const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  return workingHours[jsDay] || workingHours[String(jsDay)] || workingHours[names[jsDay]] || null;
}

export function bookingTimeWarning(workingHours, dateStr, timeStr) {
  if (!dateStr) return '';
  const day = new Date(`${String(dateStr).slice(0, 10)}T12:00:00`).getDay();
  const row = dayRow(workingHours, day);
  const hasSchedule = workingHours && typeof workingHours === 'object' && Object.keys(workingHours).length > 0;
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
    return `Ish vaqti ${String(row.start).slice(0, 5)}–${String(row.end).slice(0, 5)}. ${timeStr} bu oraliqda emas.`;
  }
  return '';
}
