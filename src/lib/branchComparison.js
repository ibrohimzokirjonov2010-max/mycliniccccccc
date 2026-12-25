import { isGhostBranch } from './clinicBranches.js';
import { clinicParts } from './clinicTime.js';
import { translate } from './appTranslate.js';

export function monthKeyOf(value) {
  const parts = clinicParts(value);
  if (!parts) return '';
  return `${parts.year}-${parts.month}`;
}

function isIncome(row) {
  const type = String(row?.type || 'income').trim().toLowerCase();
  return type === 'income' || type === 'payment' || type === "to'lov"; // i18n-allow: stored payment type alias
}

/** Revenue, patients, and appointments per real branch. Unassigned rows stay on the primary branch. */
export function branchComparisonRows({ branches, payments, patients, appointments, monthKey }) {
  const real = (branches || []).filter((branch) => branch && !branch.is_all && !isGhostBranch(branch));
  if (real.length < 2) return [];
  const primary = real.find((branch) => branch.is_primary) || real[0];
  return real.map((branch) => {
    const match = (row) => {
      const id = row?.branch_id != null && String(row.branch_id) !== '' ? String(row.branch_id) : '';
      if (!id) return String(branch.id) === String(primary.id);
      return id === String(branch.id);
    };
    const monthAppointments = (appointments || []).filter((row) => match(row) && monthKeyOf(row?.date) === monthKey);
    const monthPayments = (payments || []).filter((row) => (
      match(row) && isIncome(row) && monthKeyOf(row?.date || row?.created_at) === monthKey
    ));
    return {
      id: String(branch.id),
      name: branch.name || translate('remaining.lib.branchFallback'),
      revenue: monthPayments.reduce((sum, row) => sum + (Number(row.amount) || 0), 0),
      patients: (patients || []).filter(match).length,
      appointments: monthAppointments.length,
    };
  });
}
