/** One active branch for every list. Doctors never switch, so they are not filtered. */

export const ALL_BRANCHES_ID = 'all';
export const PRIMARY_BRANCH_KEY = 'clinic_primary_branch_id';

/** Entity name → table that stores branch_id. Users, xrays, and tooth records stay clinic-wide. */
export const BRANCH_SCOPED_TABLES = {
  Patient: 'patients',
  Appointment: 'appointments',
  Payment: 'payments',
  Expense: 'expenses',
  TreatmentPlan: 'treatment_plans',
  Debt: 'debts',
  Lead: 'leads',
  Implant: 'implants',
  Inventory: 'inventory',
  Recall: 'recalls',
  Technician: 'technicians',
  TechnicianJob: 'technician_jobs',
};

export const BRANCH_SCOPED_ENTITIES = new Set(Object.keys(BRANCH_SCOPED_TABLES));

export const PATIENT_BRANCH_ENTITIES = new Set(['Payment', 'Appointment', 'TreatmentPlan']);

export function branchScopeFromStorage(storage) {
  if (!storage || storage.getItem('user_role') === 'doctor') return { mode: 'all' };
  const stored = storage.getItem('clinic_branch_id') || '';
  if (stored === ALL_BRANCHES_ID) return { mode: 'all' };
  const primary = storage.getItem(PRIMARY_BRANCH_KEY) || '';
  const active = stored || primary;
  if (!active) return { mode: 'all' };
  return { mode: 'branch', active, primary };
}

/** Rows with no branch stay on the primary branch. A chosen branch shows only its own rows. */
export function scopeRowsToBranch(rows, scope) {
  if (!Array.isArray(rows) || !scope || scope.mode !== 'branch') return rows;
  return rows.filter((row) => {
    const id = row?.branch_id != null && String(row.branch_id) !== '' ? String(row.branch_id) : '';
    if (!id) return scope.active === scope.primary;
    return id === scope.active;
  });
}

/**
 * PostgREST `or` clause for the active branch.
 * Null branch_id rows stay visible only on the primary branch.
 * An empty string means the query stays unfiltered (all branches, or a doctor).
 */
export function branchQueryOr(scope) {
  if (!scope || scope.mode !== 'branch') return '';
  const id = String(scope.active || '');
  if (!/^\d+$/.test(id)) return '';
  const onPrimary = id === String(scope.primary || '');
  return onPrimary ? `branch_id.eq.${id},branch_id.is.null` : `branch_id.eq.${id}`;
}

/** A patient branch wins over the branch currently selected in the header. */
export function inheritedBranchId(patientBranchId, fallback) {
  if (patientBranchId != null && String(patientBranchId) !== '') return String(patientBranchId);
  if (fallback != null && String(fallback) !== '') return String(fallback);
  return '';
}

/** Stamp a real numeric branch id. Local placeholder ids are not written. */
export function branchIdForWrite(storage) {
  if (!storage || storage.getItem('user_role') === 'doctor') return '';
  const active = storage.getItem('clinic_branch_id') || '';
  const primary = storage.getItem(PRIMARY_BRANCH_KEY) || '';
  const chosen = active && active !== ALL_BRANCHES_ID ? active : primary;
  return /^\d+$/.test(chosen) ? chosen : '';
}

export function replaceBranch(branches, id, draft, clinicId) {
  const name = String(draft?.name || '').trim();
  if (!name) {
    const error = new Error('name_required');
    error.code = 'name_required';
    throw error;
  }
  return (branches || []).map((row) => (
    String(row.id) === String(id)
      ? {
        ...row,
        name,
        address: String(draft?.address || '').trim(),
        phone: String(draft?.phone || '').trim(),
        clinic_id: row.clinic_id || clinicId || '',
      }
      : row
  ));
}
