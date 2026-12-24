/**
 * One card count per treatment plan. Duplicate rows and service lines
 * are not extra plans.
 */
export function uniqueTreatmentPlans(plans = []) {
  const seen = new Set();
  const rows = [];
  (plans || []).forEach((plan, index) => {
    if (!plan || typeof plan !== 'object') return;
    const serviceLine = Boolean(plan.service_name || plan.service_id)
      && !Array.isArray(plan.services)
      && plan.total_price == null
      && !plan.name
      && !plan.title;
    if (serviceLine) return;
    const id = plan.id != null && String(plan.id) !== '' ? String(plan.id) : `idx-${index}`;
    if (seen.has(id)) return;
    seen.add(id);
    rows.push(plan);
  });
  return rows;
}

export function treatmentPlanCount(plans = []) {
  return uniqueTreatmentPlans(plans).length;
}
