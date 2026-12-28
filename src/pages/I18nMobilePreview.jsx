import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import NativeMobileLayout from '@/components/layout/NativeMobileLayout';
import MobileDashboardV2 from '@/pages/MobileDashboardV2';
import MobilePatientsV2 from '@/pages/MobilePatientsV2';
import MobileAppointmentsV2 from '@/pages/MobileAppointmentsV2';
import MobileSettings from '@/pages/MobileSettings';
import MobilePatientProfile from '@/pages/MobilePatientProfile';

const CLINIC_ID = 'qa_i18n_clinic';
const PATIENT_ID = 'patient-i18n-preview';

function seedPreviewStore() {
  if (typeof localStorage === 'undefined') return;
  const user = {
    id: 'user-i18n-admin',
    role: 'admin',
    clinic_id: CLINIC_ID,
    name: 'QA Admin',
    full_name: 'QA Admin',
  };
  localStorage.setItem('clinic_id', CLINIC_ID);
  localStorage.setItem('current_clinic_id', CLINIC_ID);
  localStorage.setItem('clinic_plan', 'premium');
  localStorage.setItem('crm_billing_token', 'preview-token');
  localStorage.setItem('user_data', JSON.stringify(user));
  localStorage.setItem('user_id', user.id);
  localStorage.setItem('user_role', 'admin');
  localStorage.setItem(`mock_db_${CLINIC_ID}_Patient`, JSON.stringify([{
    id: PATIENT_ID,
    clinic_id: CLINIC_ID,
    full_name: 'Preview Patient',
    phone: '+998901112233',
    gender: 'male',
    birth_date: '1994-03-12',
  }]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_Appointment`, JSON.stringify([]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_Payment`, JSON.stringify([]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_TreatmentPlan`, JSON.stringify([]));
}

/**
 * DEV-only mobile screens for the rendered-language check.
 * Uses the real mobile pages and dock. Does not write to the clinic database.
 */
export default function I18nMobilePreview() {
  const [params] = useSearchParams();
  const screen = params.get('screen') || 'dashboard';
  seedPreviewStore();

  useEffect(() => {
    document.documentElement.dataset.i18nPreview = screen;
  }, [screen]);

  let page = <MobileDashboardV2 />;
  if (screen === 'patients') page = <MobilePatientsV2 />;
  if (screen === 'calendar') page = <MobileAppointmentsV2 />;
  if (screen === 'settings') page = <MobileSettings />;
  if (screen === 'profile') page = <MobilePatientProfile />;

  return (
    <NativeMobileLayout>
      {page}
    </NativeMobileLayout>
  );
}

export const I18N_PREVIEW_PATIENT_ID = PATIENT_ID;
