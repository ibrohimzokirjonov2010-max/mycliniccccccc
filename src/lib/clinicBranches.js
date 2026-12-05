/** Premium branch list. Storage and plan checks stay pure so tests do not need a database. */

export const BRANCH_STORAGE_PREFIX = 'clinic_branches_v1:';
export const ACTIVE_BRANCH_KEY = 'clinic_branch_id';
export const BRANCH_EVENT = 'shifo:clinic-branch';

export function branchesAllowed(plan, role) {
  if (role === 'doctor') return false;
  return plan === 'premium';
}

export function branchStorageKey(clinicId) {
  return `${BRANCH_STORAGE_PREFIX}${String(clinicId || '').trim().toLowerCase()}`;
}

export function isMissingRelationError(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || error || '');
  return code === '42P01'
    || code === 'PGRST205'
    || /does not exist|schema cache|could not find the table/i.test(message);
}

export function normalizeBranch(raw, clinicId) {
  const name = String(raw?.name || '').trim();
  if (!name) return null;
  return {
    id: String(raw?.id || `local-${name.toLowerCase().replace(/\s+/g, '-')}`),
    clinic_id: String(raw?.clinic_id || clinicId || ''),
    name,
    address: String(raw?.address || '').trim(),
    phone: String(raw?.phone || '').trim(),
    is_primary: !!raw?.is_primary,
    created_at: raw?.created_at || null,
  };
}

export function seedPrimaryBranch(clinic) {
  if (!clinic) return [];
  const row = normalizeBranch({
    id: `primary-${clinic.id || 'clinic'}`,
    clinic_id: clinic.id,
    name: clinic.name || 'Asosiy filial',
    address: clinic.address || '',
    phone: clinic.phone || '',
    is_primary: true,
  }, clinic.id);
  return row ? [row] : [];
}

export function mergeBranchLists(lists) {
  const map = new Map();
  for (const list of lists) {
    for (const raw of list || []) {
      const branch = normalizeBranch(raw, raw?.clinic_id);
      if (!branch) continue;
      map.set(branch.id, { ...map.get(branch.id), ...branch });
    }
  }
  const rows = [...map.values()];
  if (rows.length && !rows.some((row) => row.is_primary)) {
    rows[0] = { ...rows[0], is_primary: true };
  }
  return rows.sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.name.localeCompare(b.name));
}

export function readStoredBranches(storage, clinicId) {
  if (!storage) return [];
  try {
    const raw = JSON.parse(storage.getItem(branchStorageKey(clinicId)) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function writeStoredBranches(storage, clinicId, branches) {
  storage.setItem(branchStorageKey(clinicId), JSON.stringify(branches || []));
}

export function readActiveBranchId(storage) {
  return storage?.getItem(ACTIVE_BRANCH_KEY) || '';
}

export function writeActiveBranchId(storage, id) {
  if (id) storage.setItem(ACTIVE_BRANCH_KEY, String(id));
  else storage.removeItem(ACTIVE_BRANCH_KEY);
}

export function resolveActiveBranch(branches, activeId) {
  if (activeId === 'all') return { id: 'all', name: '', is_all: true, is_primary: false };
  return (branches || []).find((row) => row.id === activeId)
    || (branches || []).find((row) => row.is_primary)
    || (branches || [])[0]
    || null;
}

export function addBranch(branches, draft, clinicId) {
  const row = normalizeBranch({
    ...draft,
    id: draft?.id || `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    clinic_id: clinicId,
    is_primary: !(branches || []).length,
    created_at: new Date().toISOString(),
  }, clinicId);
  if (!row) {
    const error = new Error('name_required');
    error.code = 'name_required';
    throw error;
  }
  return mergeBranchLists([branches, [row]]);
}

export async function loadBranches({ clinic, storage, fetchRows }) {
  const clinicId = clinic?.id || '';
  let remote = [];
  let missingTable = false;
  if (fetchRows && clinicId) {
    try {
      remote = await fetchRows(clinicId);
    } catch (error) {
      if (!isMissingRelationError(error)) throw error;
      missingTable = true;
    }
  }
  const local = readStoredBranches(storage, clinicId);
  let branches = mergeBranchLists([local, remote]);
  if (!branches.length) branches = seedPrimaryBranch(clinic);
  return { branches, missingTable };
}
