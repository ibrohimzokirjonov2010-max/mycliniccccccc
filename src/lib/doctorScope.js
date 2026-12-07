import { patientBelongsToDoctor } from './recallList.js';
import { isTestName } from './testRecords.js';

export function clinicianName(person) {
  return String(person?.full_name || person?.name || person?.doctor_name || person?.doctor || '').replace(/\s+/g, ' ').trim();
}

export function isTestStaff(person) {
  return [person?.name, person?.full_name, person?.username].some((value) => isTestName(value));
}

function namesMatch(row, doctor) {
  const mine = clinicianName(doctor).toLowerCase();
  if (!mine) return false;
  return [row?.doctor, row?.doctor_name].some((value) => String(value || '').trim().toLowerCase() === mine);
}

/** A doctor sees their own row, or an unassigned row for one of their patients. */
export function doctorSeesClinicalRow(row, doctor, patient) {
  if (!doctor?.id) return true;
  if (row?.doctor_id && String(row.doctor_id) === String(doctor.id)) return true;
  if (namesMatch(row, doctor)) return true;
  const assigned = Boolean(String(row?.doctor_id || '').trim() || clinicianName({ doctor: row?.doctor, doctor_name: row?.doctor_name }));
  if (assigned) return false;
  if (!patient) return false;
  return patientBelongsToDoctor(patient, doctor);
}

export function doctorsForImplantForm(doctors, user) {
  const list = (doctors || []).filter((person) => person && (person.role === 'doctor' || person.role === 'admin'));
  const role = String(user?.role || '').toLowerCase();
  if (role !== 'doctor') return list.filter((person) => !isTestStaff(person) || String(person.id) === String(user?.id));
  const mine = list.filter((person) => (
    String(person.id) === String(user.id)
    || clinicianName(person).toLowerCase() === clinicianName(user).toLowerCase()
  ));
  return mine.length ? mine : (user?.id ? [user] : list);
}
