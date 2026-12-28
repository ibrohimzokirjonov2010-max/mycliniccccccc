import { useState, useEffect, useCallback } from 'react';
import NewPatientFlow from '@/components/patients/NewPatientFlow';

/** Global open event: window.dispatchEvent(new Event(OPEN_QUICK_PATIENT_EVENT)) */
export const OPEN_QUICK_PATIENT_EVENT = 'myclinic:open-tezkor';
export const openQuickPatient = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(OPEN_QUICK_PATIENT_EVENT));
};

/**
 * Tezkor — opens the single-screen Yangi bemor qo'shish form in walk-in mode.
 * Patients page "Yangi bemor" still mounts NewPatientFlow without isWalkIn.
 */
export default function QuickPatientModal() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(OPEN_QUICK_PATIENT_EVENT, on);
    return () => window.removeEventListener(OPEN_QUICK_PATIENT_EVENT, on);
  }, []);

  const close = useCallback(() => setOpen(false), []);

  return (
    <NewPatientFlow
      open={open}
      onClose={close}
      isWalkIn
      mode="quick"
    />
  );
}
