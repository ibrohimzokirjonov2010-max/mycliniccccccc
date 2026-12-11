// Persist "don't bill this implant" on the existing audit_log column.
// localStorage stays as the same-browser fallback when the write cannot land.
import { base44 } from '@/api/base44Client';
import { appendPlanDismiss, setPlanOptOut } from '@/lib/implantPlanModel';

export async function rememberImplantDismissed(implantOrId, userName) {
  const id = typeof implantOrId === 'object' ? implantOrId?.id : implantOrId;
  if (id == null || id === '') return false;
  setPlanOptOut(id, true);
  try {
    let implant = typeof implantOrId === 'object' ? implantOrId : null;
    if (!implant || !Array.isArray(implant.audit_log)) {
      const rows = await base44.entities.Implant.filter({ id: String(id) }, '-created_date', 5);
      implant = (Array.isArray(rows) ? rows : []).find((row) => String(row?.id) === String(id)) || null;
    }
    if (!implant?.id) return false;
    const next = appendPlanDismiss(implant, userName);
    if (next === implant) return true;
    await base44.entities.Implant.update(implant.id, { audit_log: next.audit_log });
    return true;
  } catch (err) {
    console.error('Implant plan dismiss stayed in this browser only:', err);
    return false;
  }
}
