import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { supabase } from '@/api/supabaseClient';
import { useClinicPlan } from '@/hooks/useFeature';
import { useClinic } from '@/lib/ClinicContext';
import {
  BRANCH_EVENT,
  addBranch,
  branchDraftErrors,
  branchSwitcherAllowed,
  branchesAllowed,
  isMissingRelationError,
  loadBranches,
  normalizeBranchPhone,
  readActiveBranchId,
  rememberCreatedBranch,
  resolveActiveBranch,
  writeActiveBranchId,
  writeStoredBranches,
} from '@/lib/clinicBranches';
import { PRIMARY_BRANCH_KEY, replaceBranch } from '@/lib/branchScope';
import { branchPhoneError } from '@/lib/staffValidation';

async function fetchRows(clinicId) {
  const { data, error } = await supabase
    .from('clinic_branches')
    .select('id,clinic_id,name,address,phone,is_primary,created_at')
    .eq('clinic_id', clinicId)
    .order('is_primary', { ascending: false });
  if (error) throw error;
  return (data || []).map((row) => ({ ...row, id: String(row.id) }));
}

export function useClinicBranches() {
  const plan = useClinicPlan();
  const { user } = useAuth();
  const { clinicNameRaw, clinicAddress, clinicPhone } = useClinic();
  const canManage = branchesAllowed(plan, user?.role);
  const canSwitch = branchSwitcherAllowed(plan, user?.role);
  const allowed = canManage;
  const clinicId = localStorage.getItem('current_clinic_id') || localStorage.getItem('clinic_id') || '';
  const clinic = { id: clinicId, name: clinicNameRaw, address: clinicAddress, phone: clinicPhone };
  const [branches, setBranches] = useState([]);
  const [activeId, setActiveId] = useState(() => readActiveBranchId(localStorage));
  const [missingTable, setMissingTable] = useState(false);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!canSwitch || !clinicId) {
      setBranches([]);
      setLoading(false);
      return;
    }
    try {
      const loaded = await loadBranches({ clinic, storage: localStorage, fetchRows });
      setBranches(loaded.branches);
      setMissingTable(loaded.missingTable);
      const primary = loaded.branches.find((row) => row.is_primary);
      if (primary?.id) localStorage.setItem(PRIMARY_BRANCH_KEY, String(primary.id));
      if (!readActiveBranchId(localStorage) && primary?.id) {
        writeActiveBranchId(localStorage, primary.id);
        window.dispatchEvent(new CustomEvent(BRANCH_EVENT, { detail: { id: primary.id } }));
      }
      setActiveId(readActiveBranchId(localStorage));
    } catch (error) {
      console.error('[branches] load', error);
      const loaded = await loadBranches({ clinic, storage: localStorage });
      setBranches(loaded.branches);
    } finally {
      setLoading(false);
    }
  }, [canSwitch, clinicId, clinicNameRaw, clinicAddress, clinicPhone]);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    const onChange = () => {
      setActiveId(readActiveBranchId(localStorage));
      refresh();
    };
    window.addEventListener(BRANCH_EVENT, onChange);
    return () => window.removeEventListener(BRANCH_EVENT, onChange);
  }, [refresh]);

  const switchTo = useCallback((id) => {
    writeActiveBranchId(localStorage, id);
    setActiveId(String(id));
    window.dispatchEvent(new CustomEvent(BRANCH_EVENT, { detail: { id } }));
  }, []);

  const create = useCallback(async (draft) => {
    const fields = branchDraftErrors(draft, { branches });
    if (Object.keys(fields).length) {
      const error = new Error(fields.name || fields.address || fields.phone);
      error.code = 'validation';
      error.fields = fields;
      throw error;
    }
    const normalized = {
      ...draft,
      name: String(draft?.name || '').trim(),
      address: String(draft?.address || '').trim(),
      phone: normalizeBranchPhone(draft?.phone),
    };
    const next = addBranch(branches, normalized, clinicId);
    const created = next.find((row) => !branches.some((prev) => prev.id === row.id));
    if (!created) return { missingTable: false };
    const { data, error } = await supabase.from('clinic_branches').insert({
      clinic_id: clinicId,
      name: created.name,
      address: created.address,
      phone: created.phone,
      is_primary: created.is_primary,
    }).select('id').maybeSingle();
    if (error) {
      if (!isMissingRelationError(error)) throw error;
      writeStoredBranches(localStorage, clinicId, next);
      setBranches(next);
      setMissingTable(true);
      const localId = rememberCreatedBranch(localStorage, { id: created.id, isPrimary: created.is_primary });
      setActiveId(localId);
      window.dispatchEvent(new CustomEvent(BRANCH_EVENT, { detail: { id: localId } }));
      return { missingTable: true, id: localId };
    }
    const loaded = await loadBranches({
      clinic: { id: clinicId, name: clinicNameRaw, address: clinicAddress, phone: clinicPhone },
      storage: localStorage,
      fetchRows,
    });
    writeStoredBranches(localStorage, clinicId, loaded.branches);
    setBranches(loaded.branches);
    setMissingTable(false);
    const newId = data?.id ? String(data.id) : created.id;
    const primary = loaded.branches.find((row) => row.is_primary);
    rememberCreatedBranch(localStorage, {
      id: newId,
      isPrimary: created.is_primary || String(primary?.id) === String(newId),
    });
    if (primary?.id && String(primary.id) !== String(newId)) {
      localStorage.setItem(PRIMARY_BRANCH_KEY, String(primary.id));
    }
    setActiveId(String(newId));
    window.dispatchEvent(new CustomEvent(BRANCH_EVENT, { detail: { id: newId } }));
    return { missingTable: false, id: String(newId) };
  }, [branches, clinicId, clinicNameRaw, clinicAddress, clinicPhone]);

  const update = useCallback(async (id, draft) => {
    const fields = branchDraftErrors(draft, { branches, ignoreId: id });
    if (Object.keys(fields).length) {
      const error = new Error(fields.name || fields.address || fields.phone);
      error.code = fields.phone ? 'phone' : 'validation';
      error.fields = fields;
      throw error;
    }
    const normalized = {
      ...draft,
      name: String(draft?.name || '').trim(),
      address: String(draft?.address || '').trim(),
      phone: normalizeBranchPhone(draft?.phone),
    };
    const phoneError = branchPhoneError(normalized.phone);
    if (phoneError) {
      const error = new Error(phoneError);
      error.code = 'phone';
      throw error;
    }
    const next = replaceBranch(branches, id, normalized, clinicId);
    const row = next.find((item) => String(item.id) === String(id));
    const { error } = await supabase.from('clinic_branches').update({
      name: row.name,
      address: row.address,
      phone: row.phone,
    }).eq('id', id).eq('clinic_id', clinicId);
    if (error) {
      if (!isMissingRelationError(error)) throw error;
      writeStoredBranches(localStorage, clinicId, next);
      setBranches(next);
      setMissingTable(true);
      return { missingTable: true };
    }
    const loaded = await loadBranches({
      clinic: { id: clinicId, name: clinicNameRaw, address: clinicAddress, phone: clinicPhone },
      storage: localStorage,
      fetchRows,
    });
    writeStoredBranches(localStorage, clinicId, loaded.branches);
    setBranches(loaded.branches);
    const primary = loaded.branches.find((item) => item.is_primary);
    if (primary?.id) localStorage.setItem(PRIMARY_BRANCH_KEY, String(primary.id));
    window.dispatchEvent(new CustomEvent(BRANCH_EVENT, { detail: { id } }));
    return { missingTable: false };
  }, [branches, clinicId, clinicNameRaw, clinicAddress, clinicPhone]);

  return {
    allowed,
    canManage,
    canSwitch,
    plan,
    branches,
    active: resolveActiveBranch(branches, activeId),
    loading,
    missingTable,
    switchTo,
    create,
    update,
  };
}
