import { useEffect, useState } from 'react';
import { useIsMobile } from '@/hooks/useIsMobile';
import NativeMobileLayout from '@/components/layout/NativeMobileLayout';
import Patients from '@/pages/Patients';
import MobilePatientsV2 from '@/pages/MobilePatientsV2';

const CLINIC_ID = 'qa_patients_preview';

function seedPreviewStore() {
  if (typeof localStorage === 'undefined') return;
  const user = {
    id: 'user-patients-preview',
    role: 'admin',
    clinic_id: CLINIC_ID,
    name: 'QA Admin',
    full_name: 'QA Admin',
  };
  const patients = [
    { id: 'p-abdulaziz', clinic_id: CLINIC_ID, full_name: 'Zokirjon Abdulaziz', phone: '+998991865656', status: 'Active', last_visit: '2026-12-28' },
    { id: 'p-murod', clinic_id: CLINIC_ID, full_name: 'Odilov Murod', phone: '+998242342343', status: 'New' },
    { id: 'p-ismoil', clinic_id: CLINIC_ID, full_name: 'Zokirjonov Ismoil', phone: '+998968888558', status: 'Davolanishda', last_visit: '2026-12-10', total_debt: 3920000 },
    { id: 'p-ibrohim', clinic_id: CLINIC_ID, full_name: 'Zokirjonov Ibrohim', phone: '+998999989898', status: 'Waiting', last_visit: '2026-12-05' },
    { id: 'p-madina', clinic_id: CLINIC_ID, full_name: 'Saidova Madina', phone: '+998977770011', status: 'Active', last_visit: '2026-12-15' },
  ];
  const appointments = [
    { id: 'a1', clinic_id: CLINIC_ID, patient_id: 'p-abdulaziz', date: '2026-12-28', status: 'Completed' },
    { id: 'a2', clinic_id: CLINIC_ID, patient_id: 'p-ismoil', date: '2026-12-10', status: 'Completed' },
    { id: 'a3', clinic_id: CLINIC_ID, patient_id: 'p-ibrohim', date: '2026-12-05', status: 'Completed' },
    { id: 'a4', clinic_id: CLINIC_ID, patient_id: 'p-madina', date: '2026-12-15', status: 'Completed' },
  ];
  const plans = [
    {
      id: 'plan-ismoil',
      clinic_id: CLINIC_ID,
      patient_id: 'p-ismoil',
      status: 'Jarayonda',
      total_price: 3920000,
      services: [{ service_name: 'Treatment', price: 3920000 }],
    },
  ];

  localStorage.setItem('clinic_id', CLINIC_ID);
  localStorage.setItem('current_clinic_id', CLINIC_ID);
  localStorage.setItem('clinic_plan', 'premium');
  localStorage.setItem('crm_billing_token', 'preview-token');
  localStorage.setItem('user_data', JSON.stringify(user));
  localStorage.setItem('user_id', user.id);
  localStorage.setItem('user_role', 'admin');
  localStorage.setItem('has_completed_onboarding', 'true');
  localStorage.setItem(`mock_db_${CLINIC_ID}_Patient`, JSON.stringify(patients));
  localStorage.setItem(`mock_db_${CLINIC_ID}_Appointment`, JSON.stringify(appointments));
  localStorage.setItem(`mock_db_${CLINIC_ID}_Payment`, JSON.stringify([]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_TreatmentPlan`, JSON.stringify(plans));
  localStorage.setItem(`mock_db_${CLINIC_ID}_User`, JSON.stringify([user]));
}

seedPreviewStore();

/**
 * DEV-only patients list preview. Seeds local rows and renders the real list
 * so the redesigned directory can be checked without a clinic login.
 */
export default function PatientsListPreview() {
  const isMobile = useIsMobile(1024);
  const [ready, setReady] = useState(() => sessionStorage.getItem('qa_patients_preview_boot') === '1');
  seedPreviewStore();

  useEffect(() => {
    document.documentElement.dataset.patientsPreview = '1';
    if (ready) return undefined;
    sessionStorage.setItem('qa_patients_preview_boot', '1');
    window.location.reload();
    return undefined;
  }, [ready]);

  if (!ready) return null;

  if (isMobile) {
    return (
      <NativeMobileLayout>
        <MobilePatientsV2 />
      </NativeMobileLayout>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7F9]">
      <div className="mx-auto max-w-6xl px-6 py-6">
        <Patients />
      </div>
    </div>
  );
}
