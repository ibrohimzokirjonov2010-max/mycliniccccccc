/** Keep a newer mobile calendar reload from being overwritten by an older in-flight request. */
export function shouldApplyMobileLoad(requestId, latestId) {
  return Number(requestId) === Number(latestId);
}

export function appointmentDateKey(value) {
  const raw = String(value || '').split('T')[0].split(' ')[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const dotted = raw.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (dotted) return `${dotted[3]}-${dotted[2]}-${dotted[1]}`;
  return '';
}

/**
 * After save, open the appointment date.
 * Barcha stays Barcha. A different selected doctor chip switches to the saved doctor.
 */
export function resolveMobileSaveView({ saved, selectedDoctorId } = {}) {
  const dateKey = appointmentDateKey(saved?.date);
  const savedDoctorId = saved?.doctor_id == null || saved?.doctor_id === '' ? null : String(saved.doctor_id);
  const currentDoctorId = selectedDoctorId == null || selectedDoctorId === '' ? null : String(selectedDoctorId);
  const doctorId = currentDoctorId && savedDoctorId && currentDoctorId !== savedDoctorId
    ? savedDoctorId
    : currentDoctorId;
  return { dateKey, doctorId };
}

export function mergeSavedAppointment(list, saved) {
  if (!saved?.id) return Array.isArray(list) ? list : [];
  const rows = Array.isArray(list) ? list : [];
  const next = rows.filter((row) => String(row.id) !== String(saved.id));
  next.push(saved);
  return next;
}
