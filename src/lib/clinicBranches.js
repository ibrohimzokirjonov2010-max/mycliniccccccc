/** Premium branch list. Storage and plan checks stay pure so tests do not need a database. */

export const BRANCH_STORAGE_PREFIX = 'clinic_branches_v1:';
export const ACTIVE_BRANCH_KEY = 'clinic_branch_id';
export const BRANCH_EVENT = 'shifo:clinic-branch';

function normalizedRole(role) {
  return String(role || '').trim().toLowerCase();
}

/** Who may insert a branch. Matches clinic_branches RLS: premium and admin or owner. */
export function branchesAllowed(plan, role) {
  const normalized = normalizedRole(role);
  return plan === 'premium' && (normalized === 'admin' || normalized === 'owner');
}

/** Who may see the switcher. Doctors stay on the whole clinic; other premium roles can switch. */
export function branchSwitcherAllowed(plan, role) {
  if (normalizedRole(role) === 'doctor') return false;
  return plan === 'premium';
}

export function isPlaceholderBranch(branch) {
  return String(branch?.id || '').startsWith('primary-');
}

export function isGhostBranch(branch) {
  const id = String(branch?.id || '');
  return id.startsWith('local-') || id.startsWith('primary-');
}

/** A `primary-…` row is the unsaved clinic card, not a branch that already occupies the primary slot. */
export function countsAsExistingBranch(branch) {
  return !!branch && !isPlaceholderBranch(branch);
}

const BRANCH_PHONE_RE = /^\+998\d{9}$/;

/** Store +998 and 9 digits. Spaced `+998 XX XXX XX XX` is accepted. */
export function normalizeBranchPhone(phone) {
  const raw = String(phone || '').trim();
  if (!raw) return '';
  const compact = raw.replace(/[\s()-]/g, '');
  if (BRANCH_PHONE_RE.test(compact)) return compact;
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 9) return `+998${digits}`;
  if (digits.length === 12 && digits.startsWith('998')) return `+${digits}`;
  return compact;
}

export function branchNameTaken(branches, name, ignoreId) {
  const key = String(name || '').trim().toLowerCase();
  if (!key) return false;
  return (branches || []).some((row) => {
    if (!row || isPlaceholderBranch(row)) return false;
    if (ignoreId && String(row.id) === String(ignoreId)) return false;
    return String(row.name || '').trim().toLowerCase() === key;
  });
}

export function branchDraftErrors(draft, { branches, ignoreId } = {}) {
  const errors = {};
  if (!String(draft?.name || '').trim()) errors.name = 'name';
  if (!String(draft?.address || '').trim()) errors.address = 'address';
  const phone = String(draft?.phone || '').trim();
  if (phone && !BRANCH_PHONE_RE.test(normalizeBranchPhone(phone))) errors.phone = 'phone';
  if (!errors.name && branchNameTaken(branches, draft?.name, ignoreId)) errors.name = 'duplicate';
  return errors;
}

export function branchSaveErrorCode(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || '');
  if (error?.fields?.name === 'duplicate' || code === '23505' || /duplicate key/i.test(message)) return 'duplicate';
  if (code === '42501' || code === 'PGRST301' || /row-level security|permission denied/i.test(message)) return 'rejected';
  if (error?.fields?.phone || /phone/i.test(message)) return 'phone';
  if (error?.fields?.address || /address/i.test(message)) return 'address';
  if (error?.fields?.name || /name/i.test(message)) return 'name';
  return 'unknown';
}

export function rememberCreatedBranch(storage, { id, isPrimary } = {}) {
  if (!storage || id == null || id === '') return '';
  const next = String(id);
  writeActiveBranchId(storage, next);
  if (isPrimary) storage.setItem('clinic_primary_branch_id', next);
  return next;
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
    name: clinic.name || 'Asosiy filial', // i18n-allow: stored default branch name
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
    is_primary: !(branches || []).some(countsAsExistingBranch),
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
  let local = readStoredBranches(storage, clinicId);
  if (!missingTable) local = local.filter((row) => !isGhostBranch(row));
  let branches = mergeBranchLists([local, remote]);
  if (!branches.length) branches = seedPrimaryBranch(clinic);
  return { branches, missingTable };
}
