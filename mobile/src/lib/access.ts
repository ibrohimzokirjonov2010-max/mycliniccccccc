import type { CrmUser } from '../api/types';

type Row = {
  id?: string;
  doctor_id?: string | null;
  doctor_name?: string | null;
  main_treatment_provider?: string | null;
  created_by_id?: string | null;
  patient_id?: string | null;
};

/**
 * Same page rules as the web CRM (`src/lib/roleNav.js` accessDecision).
 * Admin and owner keep every page. A stored true/false wins.
 * Doctors otherwise open patients and visits only. Clinic finance stays closed.
 */
const DOCTOR_OPEN_PAGES = new Set(['patients', 'appointments', 'inventory']);
const ADMIN_ONLY_PAGES = new Set(['expenses', 'reports', 'staff', 'payroll']);

export type PageKey =
  | 'patients'
  | 'appointments'
  | 'payments'
  | 'debts'
  | 'inventory'
  | 'expenses'
  | 'reports'
  | 'staff'
  | 'payroll';

export function canAccess(user: CrmUser | null | undefined, pageKey: PageKey): boolean {
  if (!user) return false;
  if (user.role === 'admin' || user.role === 'owner') return true;
  const explicit = user.page_access?.[pageKey];
  if (explicit === true) return true;
  if (explicit === false) return false;
  if (user.role === 'doctor') return DOCTOR_OPEN_PAGES.has(pageKey);
  if (ADMIN_ONLY_PAGES.has(pageKey)) return false;
  return true;
}

function clinicianName(user: CrmUser): string {
  return (user.full_name || user.name || '').trim().toLowerCase();
}

/** Same patient scope as the web CRM: own rows, and rows with no doctor assigned. */
export function visibleToDoctor<T extends Row>(rows: T[], user: CrmUser | null, kind: 'patient' | 'visit'): T[] {
  if (!user || user.role !== 'doctor') return rows;
  const id = String(user.id);
  const name = clinicianName(user);
  return rows.filter((row) => {
    if (kind === 'patient') return patientBelongsToDoctor(row, id, name);
    return visitBelongsToDoctor(row, id, name, null);
  });
}

export function visibleVisits<T extends Row>(rows: T[], user: CrmUser | null, ownPatientIds: ReadonlySet<string>): T[] {
  if (!user || user.role !== 'doctor') return rows;
  const id = String(user.id);
  const name = clinicianName(user);
  return rows.filter((row) => visitBelongsToDoctor(row, id, name, ownPatientIds));
}

/**
 * Same patient list as the web doctor filter: match the treatment provider,
 * or a patient this doctor created. `created_by_id` from an admin or receptionist
 * is not an assignment, so that patient stays visible when no doctor is set.
 */
function patientBelongsToDoctor(row: Row, id: string, name: string): boolean {
  const provider = String(row.main_treatment_provider || '').trim();
  const doctorId = String(row.doctor_id || '').trim();
  const doctorName = String(row.doctor_name || '').trim();
  const createdBy = String(row.created_by_id || '').trim();
  if (!provider && !doctorId && !doctorName) return true;
  if (provider === id || (!!name && provider.toLowerCase() === name)) return true;
  if (doctorId === id || (!!name && doctorName.toLowerCase() === name)) return true;
  return createdBy === id;
}

function visitBelongsToDoctor(row: Row, id: string, name: string, ownPatientIds: ReadonlySet<string> | null): boolean {
  if (row.doctor_id != null && String(row.doctor_id) === id) return true;
  if (name && String(row.doctor_name || '').trim().toLowerCase() === name) return true;
  const assigned = Boolean(String(row.doctor_id || '').trim() || String(row.doctor_name || '').trim());
  if (assigned) return false;
  if (!ownPatientIds) return false;
  return ownPatientIds.has(String(row.patient_id || ''));
}
