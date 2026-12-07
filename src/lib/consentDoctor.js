import { resolveDoctorLabel } from './displayText.js';

function isDemoName(name) {
  return /^demo(\s|$)/i.test(String(name || '').trim());
}

function doctorSelfName(user) {
  const name = String(user?.full_name || user?.name || '').trim();
  if (!name || isDemoName(name)) return '';
  return name;
}

/**
 * The name printed on an e-consent is the patient's doctor.
 * A signed-in "Demo Admin" is not used when the patient already has a doctor.
 */
export function consentDoctorName({ patient, user, doctors = [], plans = [] } = {}) {
  const planName = (plans || [])
    .map((plan) => plan?.doctor_name || plan?.doctor)
    .find((name) => name && !isDemoName(name) && !/^(usr|user)[-_]/i.test(String(name)));
  const resolved = resolveDoctorLabel(
    patient?.doctor_name || patient?.main_treatment_provider,
    doctors,
    planName || '',
  );
  if (resolved && !isDemoName(resolved)) return resolved;
  if (String(user?.role || '').toLowerCase() === 'doctor') {
    const self = doctorSelfName(user);
    if (self) return self;
  }
  return '';
}
