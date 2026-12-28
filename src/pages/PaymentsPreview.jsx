import { useEffect, useState } from 'react';
import NativeMobileLayout from '@/components/layout/NativeMobileLayout';
import Sidebar from '@/components/layout/Sidebar';
import Topbar from '@/components/layout/Topbar';
import Payments from '@/pages/Payments';
import MobilePaymentsV2 from '@/pages/MobilePaymentsV2';
import { useIsMobile } from '@/hooks/useIsMobile';

const CLINIC_ID = 'qa_payments_clinic';

function seedPreviewStore() {
  if (typeof localStorage === 'undefined') return;
  const user = {
    id: 'user-qa-admin',
    role: 'admin',
    clinic_id: CLINIC_ID,
    name: 'Ibrohim Dent',
    full_name: 'Ibrohim Dent',
  };
  const patients = [
    { id: 'p1', clinic_id: CLINIC_ID, full_name: 'Zokirjon Abdulaziz', phone: '+998901112233', total_debt: 0, total_paid: 500000 },
    { id: 'p2', clinic_id: CLINIC_ID, full_name: 'Odilov Murod', phone: '+998933334455', total_debt: 800000, total_paid: 1200000 },
    { id: 'p3', clinic_id: CLINIC_ID, full_name: 'Zokirjonov Ismail', phone: '+998977770011', total_debt: 0, total_paid: 800000 },
    { id: 'p4', clinic_id: CLINIC_ID, full_name: 'Zokirjonov Ibrohim', phone: '+998909998877', total_debt: 560000, total_paid: 650000 },
  ];
  const plans = [
    { id: 'pl1', clinic_id: CLINIC_ID, patient_id: 'p1', patient_name: 'Zokirjon Abdulaziz', name: 'Davolash', status: 'Completed', total_price: 500000, created_date: '2026-12-28T09:00:00.000Z', services: [{ name: 'Davolash', price: 500000, status: 'completed' }] }, // i18n-allow: preview fixture
    { id: 'pl2', clinic_id: CLINIC_ID, patient_id: 'p2', patient_name: 'Odilov Murod', name: 'Implantatsiya', status: 'In Progress', total_price: 2000000, created_date: '2026-12-27T09:00:00.000Z', services: [{ name: 'Implantatsiya', price: 2000000, status: 'in_progress' }] }, // i18n-allow: preview fixture
    { id: 'pl3', clinic_id: CLINIC_ID, patient_id: 'p3', patient_name: 'Zokirjonov Ismail', name: 'Karies davolash, Plomba', status: 'Completed', total_price: 800000, created_date: '2026-12-25T09:00:00.000Z', services: [{ name: 'Karies davolash', price: 400000, status: 'completed' }, { name: 'Plomba', price: 400000, status: 'completed' }] }, // i18n-allow: preview fixture
    { id: 'pl4', clinic_id: CLINIC_ID, patient_id: 'p4', patient_name: 'Zokirjonov Ibrohim', name: 'Fotopolimer plomba', status: 'In Progress', total_price: 1210000, created_date: '2026-12-23T09:00:00.000Z', services: [{ name: 'Fotopolimer plomba', price: 1210000, status: 'in_progress' }] }, // i18n-allow: preview fixture
  ];
  const payments = [
    { id: 'pay1', clinic_id: CLINIC_ID, patient_id: 'p1', patient_name: 'Zokirjon Abdulaziz', type: 'Income', amount: 500000, method: 'Cash', category: 'Davolash', service_name: 'Davolash', date: '2026-12-28T14:30:00+05:00', created_date: '2026-12-28T14:30:00+05:00', doctor_name: 'Ibrohim Dent' }, // i18n-allow: preview fixture
    { id: 'pay2', clinic_id: CLINIC_ID, patient_id: 'p2', patient_name: 'Odilov Murod', type: 'Income', amount: 1200000, method: 'Card', category: 'Implantatsiya', service_name: 'Implantatsiya', date: '2026-12-27T16:20:00+05:00', created_date: '2026-12-27T16:20:00+05:00', doctor_name: 'Ibrohim Dent' }, // i18n-allow: preview fixture
    { id: 'pay3', clinic_id: CLINIC_ID, patient_id: 'p3', patient_name: 'Zokirjonov Ismail', type: 'Income', amount: 800000, method: 'Cash', category: 'Karies davolash, Plomba', service_name: 'Karies davolash, Plomba', date: '2026-12-25T11:10:00+05:00', created_date: '2026-12-25T11:10:00+05:00', doctor_name: 'Ibrohim Dent' }, // i18n-allow: preview fixture
    { id: 'pay4', clinic_id: CLINIC_ID, patient_id: 'p4', patient_name: 'Zokirjonov Ibrohim', type: 'Income', amount: 650000, method: 'Cash', category: 'Fotopolimer plomba', service_name: 'Fotopolimer plomba', date: '2026-12-23T15:40:00+05:00', created_date: '2026-12-23T15:40:00+05:00', doctor_name: 'Ibrohim Dent' }, // i18n-allow: preview fixture
  ];

  localStorage.setItem('crm_billing_token', 'qa-preview-token');
  localStorage.setItem('clinic_id', CLINIC_ID);
  localStorage.setItem('current_clinic_id', CLINIC_ID);
  localStorage.setItem('clinic_plan', 'premium');
  localStorage.setItem('user_data', JSON.stringify(user));
  localStorage.setItem('user_id', user.id);
  localStorage.setItem('user_role', 'admin');
  localStorage.setItem('user_name', user.name);
  localStorage.setItem('has_completed_onboarding', 'true');
  localStorage.setItem(`mock_db_${CLINIC_ID}_Patient`, JSON.stringify(patients));
  localStorage.setItem(`mock_db_${CLINIC_ID}_TreatmentPlan`, JSON.stringify(plans));
  localStorage.setItem(`mock_db_${CLINIC_ID}_Payment`, JSON.stringify(payments));
  localStorage.setItem(`mock_db_${CLINIC_ID}_Appointment`, JSON.stringify([]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_Service`, JSON.stringify([]));
  localStorage.setItem(`mock_db_${CLINIC_ID}_User`, JSON.stringify([user]));
  localStorage.setItem('system_clinics', JSON.stringify([{ id: CLINIC_ID, name: 'Ibrohim Dent', clinic_id: CLINIC_ID, plan: 'premium', expires_at: '2027-12-31' }]));
}

/**
 * DEV-only To'lovlar preview. Seeds local rows and renders the real payments
 * pages so the redesigned board can be checked without a clinic login.
 */
export default function PaymentsPreview() {
  const isMobile = useIsMobile(1024);
  const [collapsed, setCollapsed] = useState(false);
  const needsReload = typeof localStorage !== 'undefined' && !localStorage.getItem('crm_billing_token');
  if (!needsReload) seedPreviewStore();

  useEffect(() => {
    if (needsReload) {
      seedPreviewStore();
      window.location.reload();
      return undefined;
    }
    const root = document.documentElement;
    root.style.setProperty('--app-safe-top', '12px');
    root.style.setProperty('--app-safe-bottom', '34px');
    return undefined;
  }, [needsReload]);

  if (needsReload) return null;

  if (isMobile) {
    return (
      <NativeMobileLayout>
        <MobilePaymentsV2 />
      </NativeMobileLayout>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8FAFC]">
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((v) => !v)} mobileOpen={false} onMobileClose={() => {}} />
      <div className="flex flex-col flex-1 min-w-0 relative">
        <Topbar onMenuClick={() => {}} sidebarCollapsed={collapsed} />
        <main className="flex-1 overflow-y-auto px-5 py-3 pb-6 relative no-scrollbar">
          <div className="max-w-[1600px] mx-auto w-full">
            <Payments />
          </div>
        </main>
      </div>
    </div>
  );
}
