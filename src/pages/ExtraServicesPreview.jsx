import { useEffect } from 'react';
import ExtraServicesSection from '@/components/implants/ExtraServicesSection';
import ExtraServicesManagerModal from '@/components/implants/ExtraServicesManagerModal';
import { DEFAULT_EXTRA_SERVICES } from '@/components/implants/ExtraServicesManagerModal';
import {
  extraServiceCatalogStorageKey,
  writeExtraServiceCatalog,
} from '@/lib/extraServiceCategories';

const CLINIC_ID = 'qa_extra_category_clinic';

function seedPreviewCatalog() {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem('clinic_id', CLINIC_ID);
  localStorage.setItem('current_clinic_id', CLINIC_ID);
  localStorage.setItem('clinic_plan', 'premium');
  localStorage.setItem('app_language', localStorage.getItem('app_language') || 'uz');
  if (!localStorage.getItem(extraServiceCatalogStorageKey(CLINIC_ID))) {
    writeExtraServiceCatalog(DEFAULT_EXTRA_SERVICES, localStorage, CLINIC_ID);
  }
}

/** DEV-only extra-services catalog for mocked category screenshots. */
export default function ExtraServicesPreview() {
  seedPreviewCatalog();
  const mobile = typeof window !== 'undefined' && window.innerWidth < 768;

  useEffect(() => {
    document.documentElement.dataset.extraServicesPreview = mobile ? 'mobile' : 'desktop';
  }, [mobile]);

  if (mobile) {
    return (
      <div className="min-h-[100dvh] bg-slate-100 p-3">
        <ExtraServicesManagerModal open onClose={() => {}} onServicesUpdated={() => {}} />
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-slate-50 p-6">
      <ExtraServicesSection
        patientOperations={[]}
        patients={[]}
        onServicesUpdated={() => {}}
      />
    </div>
  );
}
