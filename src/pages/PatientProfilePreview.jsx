import { useIsMobile } from '@/hooks/useIsMobile';
import NativeMobileLayout from '@/components/layout/NativeMobileLayout';
import MobilePatientProfile from '@/pages/MobilePatientProfile';
import PatientProfile from '@/pages/PatientProfile';

const CLINIC_ID = 'qa_profile_clinic';
const PATIENT_ID = 'patient-odilov-murod';

function seedPreviewStore(fullName = 'Odilov Murod') { // i18n-allow: preview seed data
  if (typeof localStorage === 'undefined') return;
  const user = {
    id: 'user-qa-admin',
    role: 'admin',
    clinic_id: CLINIC_ID,
    name: 'QA Admin',
    full_name: 'QA Admin',
  };
  const patient = {
    id: PATIENT_ID,
    clinic_id: CLINIC_ID,
    full_name: fullName, // i18n-allow: preview seed data
    phone: '+998901112233',
    gender: 'male',
    birth_date: '1994-03-12',
    blood_group: 'A+',
    notes: 'Nazorat eslatmasi', // i18n-allow: preview seed data
  };
  const plan = {
    id: 'plan-odilov-1',
    clinic_id: CLINIC_ID,
    patient_id: PATIENT_ID,
    patient_name: fullName, // i18n-allow: preview seed data
    name: 'Plomba · 16, 26', // i18n-allow: preview seed data
    status: 'in_progress',
    total_price: 2400000,
    created_date: '2026-12-20T10:00:00.000Z',
    services: [
      { service_name: 'Plomba', tooth_number: '16', price: 400000, status: 'completed', completed: true }, // i18n-allow: preview seed data
      { service_name: 'Karies', tooth_number: '26', price: 200000, status: 'planned' }, // i18n-allow: preview seed data
      { service_name: 'Kanal davolash', tooth_number: '36', price: 800000, status: 'completed', completed: true }, // i18n-allow: preview seed data
      { service_name: 'Sirkon toj', tooth_number: '11', price: 1000000, status: 'planned' }, // i18n-allow: preview seed data
    ],
  };
  localStorage.setItem('clinic_id', CLINIC_ID);
  localStorage.setItem('current_clinic_id', CLINIC_ID);
  localStorage.setItem('clinic_plan', 'premium');
  localStorage.setItem('user_data', JSON.stringify(user));
  localStorage.setItem('user_id', user.id);
  localStorage.setItem('user_role', 'admin');
  localStorage.setItem(`mock_db_${CLINIC_ID}_Patient`, JSON.stringify([patient]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_TreatmentPlan`, JSON.stringify([plan]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_Payment`, JSON.stringify([]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_Appointment`, JSON.stringify([]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_ToothRecord`, JSON.stringify([
    {
      id: 'tr-46',
      clinic_id: CLINIC_ID,
      patient_id: PATIENT_ID,
      tooth_number: '46',
      treatment: 'Plomba', // i18n-allow: preview seed data
      condition: 'Plomba', // i18n-allow: preview seed data
      notes: 'Plomba', // i18n-allow: preview seed data
      created_date: '2026-12-18T10:00:00.000Z',
    },
  ]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_User`, JSON.stringify([user]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_Implant`, JSON.stringify([]));
}

/**
 * DEV-only Bemor profili preview. Seeds local rows and renders the real
 * mobile/desktop profile so the chart can be checked without a clinic login.
 */
export default function PatientProfilePreview() {
  const requestedName = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('name')
    : '';
  seedPreviewStore(requestedName || 'Odilov Murod'); // i18n-allow: preview seed data
  const isMobile = useIsMobile(1024);
  if (!isMobile) return <PatientProfile />;
  return (
    <NativeMobileLayout>
      <MobilePatientProfile />
    </NativeMobileLayout>
  );
}

export const PREVIEW_PATIENT_ID = PATIENT_ID;
