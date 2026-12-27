/**
 * Who appears as a doctor column on the appointments schedule.
 * Doctors stay visible. Receptionists and assistants stay hidden.
 * Owners and admins stay visible until they turn the flag off, so existing
 * clinics keep the same columns.
 */

function decodeTech(notes) {
  const raw = typeof notes === 'string' ? notes : '';
  if (!raw.startsWith('[TECH_DATA]')) return {};
  const end = raw.indexOf('[END_TECH]');
  if (end < 12) return {};
  try {
    const parsed = JSON.parse(raw.slice(11, end));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function readShowOnScheduleFlag(user) {
  if (!user || typeof user !== 'object') return null;
  const direct = user.show_on_schedule;
  if (direct === true || direct === 'true' || direct === 1) return true;
  if (direct === false || direct === 'false' || direct === 0) return false;
  const tech = decodeTech(user.notes);
  const stored = tech.show_on_schedule;
  if (stored === true || stored === 'true' || stored === 1) return true;
  if (stored === false || stored === 'false' || stored === 0) return false;
  return null;
}

export function canToggleScheduleVisibility(user) {
  const role = String(user?.role || '').toLowerCase();
  return role === 'admin' || role === 'owner';
}

export function appearsOnSchedule(user) {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase();
  if (role === 'receptionist' || role === 'assistant') return false;
  const flag = readShowOnScheduleFlag(user);
  if (role === 'doctor' || role === 'shifokor' || role === 'dentist') {
    return flag !== false;
  }
  if (role === 'admin' || role === 'owner' || !role) {
    return flag !== false;
  }
  return false;
}

export function scheduleDoctors(users) {
  return (users || []).filter((user) => appearsOnSchedule(user));
}
