/** One active branch for every list. Doctors never switch, so they are not filtered. */

export const ALL_BRANCHES_ID = 'all';
export const PRIMARY_BRANCH_KEY = 'clinic_primary_branch_id';

export const BRANCH_SCOPED_ENTITIES = new Set([
  'Patient',
  'Appointment',
  'Payment',
  'Expense',
  'TreatmentPlan',
  'Debt',
  'Lead',
]);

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
