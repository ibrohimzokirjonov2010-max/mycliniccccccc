import {
  calendarWindowFromSchedule,
  formatPublicWorkingHours,
  isValidPublicHours,
  scheduleFromClinic,
  uniqueSortedDays,
} from './publicWorkingHours.js';

/** Missing is_public means the public /p/:slug page is open for a new clinic. */
export function isPublicPagePublished(value) {
  if (value === false || value === 'false' || value === 0 || value === '0') return false;
  return true;
}

export function usableLegacyHoursText(text) {
  const raw = text == null ? '' : String(text).trim();
  if (!raw || raw === '[object Object]') return '';
  return raw;
}

/**
 * First save of Klinika sahifasi must keep the days already shown
 * (Du–Ju / Du–Sha) instead of writing a blank or "[object Object]" value.
 */
export function publicPageHoursForSave({
  workingDays,
  openTime,
  closeTime,
  legacyHoursText,
  clinic,
} = {}) {
  const loaded = scheduleFromClinic(clinic || {});
  const legacy = usableLegacyHoursText(legacyHoursText);
  if (legacy) {
    const parsedLegacy = scheduleFromClinic({ ...clinic, working_hours: legacy });
    return {
      working_hours: legacy,
      calendar_start_hour: calendarWindowFromSchedule(parsedLegacy).start,
      calendar_end_hour: calendarWindowFromSchedule(parsedLegacy).end,
      days: parsedLegacy.days,
      ok: parsedLegacy.ok !== false,
    };
  }

  const days = uniqueSortedDays(workingDays?.length ? workingDays : loaded.days);
  const open = openTime || loaded.open;
  const close = closeTime || loaded.close;
  const schedule = { days, open, close };
  const windowHours = calendarWindowFromSchedule(schedule);
  return {
    working_hours: formatPublicWorkingHours(schedule),
    calendar_start_hour: windowHours.start,
    calendar_end_hour: windowHours.end,
    days,
    open,
    close,
    ok: isValidPublicHours(schedule),
  };
}
