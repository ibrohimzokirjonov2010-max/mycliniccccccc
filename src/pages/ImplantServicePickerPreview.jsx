import ImplantForm from '@/components/implants/ImplantForm';
import { DEFAULT_EXTRA_SERVICES } from '@/components/implants/ExtraServicesManagerModal';
import {
  extraServiceCatalogStorageKey,
  writeExtraServiceCatalog,
} from '@/lib/extraServiceCategories';

const CLINIC_ID = 'qa_implant_picker_clinic';

const PREVIEW_PATIENTS = [
  { id: 'preview-1', full_name: 'Ali Valiyev', phone: '+998901112233' },
];

function seedPickerPreview() {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem('clinic_id', CLINIC_ID);
  localStorage.setItem('current_clinic_id', CLINIC_ID);
  localStorage.setItem('clinic_plan', 'premium');
  localStorage.setItem('system_users', JSON.stringify([
    { id: 'preview-doctor', full_name: 'Preview Doctor', role: 'doctor', clinic_id: CLINIC_ID },
  ]));
  if (!localStorage.getItem(extraServiceCatalogStorageKey(CLINIC_ID))) {
    writeExtraServiceCatalog(DEFAULT_EXTRA_SERVICES, localStorage, CLINIC_ID);
  }
}

/** DEV-only: open the implant wizard directly on the extra-service picker. */
export default function ImplantServicePickerPreview() {
  seedPickerPreview();
  return (
    <div className="min-h-[100dvh] bg-slate-300" data-testid="implant-service-picker-preview">
      <ImplantForm
        open
        startAtServices
        onClose={() => {}}
        patients={PREVIEW_PATIENTS}
        knownPatientImplants={[]}
        services={[]}
        onSaved={() => {}}
      />
    </div>
  );
}
