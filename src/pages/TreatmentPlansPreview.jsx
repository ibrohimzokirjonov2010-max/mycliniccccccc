import { useEffect } from 'react';
import NativeMobileLayout from '@/components/layout/NativeMobileLayout';
import MobileTreatmentPlansV2 from '@/pages/MobileTreatmentPlansV2';

const CLINIC_ID = 'qa_plans_clinic';

function seedPreviewStore() {
  if (typeof localStorage === 'undefined') return;
  const user = {
    id: 'user-qa-admin',
    role: 'admin',
    clinic_id: CLINIC_ID,
    name: 'QA Admin',
    full_name: 'QA Admin',
  };
  const patients = [
    { id: 'p-karimov', clinic_id: CLINIC_ID, full_name: 'Abdullayevich Karimov Abdurahmonovich', phone: '+998901112233' },
    { id: 'p-abdullayev', clinic_id: CLINIC_ID, full_name: 'Abdullayev Jasur', phone: '+998909998877' },
    { id: 'p-odilov', clinic_id: CLINIC_ID, full_name: 'Odilov Murod', phone: '+998933334455' },
    { id: 'p-saidova', clinic_id: CLINIC_ID, full_name: 'Saidova Madina', phone: '+998977770011' },
  ];
  const plans = [
    {
      id: 'plan-1',
      clinic_id: CLINIC_ID,
      patient_id: 'p-karimov',
      patient_name: 'Abdullayevich Karimov Abdurahmonovich',
      name: 'IMPLANT · 46', // i18n-allow: seed catalog value
      status: 'Planned',
      total_price: 2400000,
      created_date: '2026-12-21T10:00:00.000Z',
      services: [
        { tooth_id: 'lr6', tooth_number: '46', items: [{ service_name: 'Implant', status: 'planned', price: 2400000 }] },
        { tooth_id: 'ur6', tooth_number: '16', items: [{ service_name: 'Koronka', status: 'planned', price: 0 }] }, // i18n-allow: seed catalog value
        { tooth_id: 'ul6', tooth_number: '26', items: [{ service_name: 'Plomba', status: 'planned', price: 0 }] }, // i18n-allow: seed catalog value
        { tooth_id: 'll6', tooth_number: '36', items: [{ service_name: 'Kanal', status: 'planned', price: 0 }] }, // i18n-allow: seed catalog value
      ],
    },
    {
      id: 'plan-2',
      clinic_id: CLINIC_ID,
      patient_id: 'p-abdullayev',
      patient_name: 'Abdullayev Jasur',
      name: 'Plomba · 16, 26', // i18n-allow: seed catalog value
      status: 'In Progress',
      total_price: 1800000,
      created_date: '2026-12-20T10:00:00.000Z',
      services: [
        { tooth_id: 'ur6', tooth_number: '16', items: [{ service_name: 'Plomba', status: 'completed', price: 400000 }] }, // i18n-allow: seed catalog value
        { tooth_id: 'ul6', tooth_number: '26', items: [{ service_name: 'Karies', status: 'planned', price: 200000 }] }, // i18n-allow: seed catalog value
      ],
    },
    {
      id: 'plan-3',
      clinic_id: CLINIC_ID,
      patient_id: 'p-odilov',
      patient_name: 'Odilov Murod',
      name: 'Kanal davolash · 36', // i18n-allow: seed catalog value
      status: 'Completed',
      total_price: 950000,
      created_date: '2026-12-18T10:00:00.000Z',
      services: [
        { tooth_id: 'll6', tooth_number: '36', items: [{ service_name: 'Kanal', status: 'completed', price: 950000 }] }, // i18n-allow: seed catalog value
      ],
    },
    {
      id: 'plan-4',
      clinic_id: CLINIC_ID,
      patient_id: 'p-saidova',
      patient_name: 'Saidova Madina',
      name: 'Gigiena', // i18n-allow: seed catalog value
      status: 'Planned',
      total_price: 180000,
      created_date: '2026-12-17T10:00:00.000Z',
      services: [
        { tooth_id: 'general', items: [{ service_name: 'Tozalash', status: 'planned', price: 180000 }] }, // i18n-allow: seed catalog value
      ],
    },
  ];

  localStorage.setItem('clinic_id', CLINIC_ID);
  localStorage.setItem('current_clinic_id', CLINIC_ID);
  localStorage.setItem('clinic_plan', 'premium');
  localStorage.setItem('user_data', JSON.stringify(user));
  localStorage.setItem('user_id', user.id);
  localStorage.setItem('user_role', 'admin');
  localStorage.setItem('has_completed_onboarding', 'true');
  localStorage.setItem(`mock_db_${CLINIC_ID}_Patient`, JSON.stringify(patients));
  localStorage.setItem(`mock_db_${CLINIC_ID}_TreatmentPlan`, JSON.stringify(plans));
  localStorage.setItem(`mock_db_${CLINIC_ID}_Payment`, JSON.stringify([]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_Appointment`, JSON.stringify([]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_Service`, JSON.stringify([]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_User`, JSON.stringify([user]));
}

/**
 * DEV-only Davolash rejalari preview. Seeds local rows and renders the real
 * mobile list so compact cards can be checked without a clinic login.
 */
export default function TreatmentPlansPreview() {
  seedPreviewStore();
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--app-safe-top', '59px');
    root.style.setProperty('--app-safe-bottom', '34px');
  }, []);
  return (
    <NativeMobileLayout>
      <MobileTreatmentPlansV2 />
    </NativeMobileLayout>
  );
}
