/** One open plan per tooth. Appointment and "Rejaga qo'shish" must not each create a plan. */

const CLOSED = new Set(['completed', 'cancelled', 'canceled', 'rejected', 'done']);

export function planIsOpen(plan) {
  return !CLOSED.has(String(plan?.status || '').trim().toLowerCase());
}

export function toothTokens(value) {
  return [...new Set(String(value ?? '').split(/[^0-9]+/).filter((token) => token.length >= 2))];
}

export function planTeeth(plan) {
  const fromField = toothTokens(plan?.tooth_number);
  const fromLines = (plan?.services || []).flatMap((row) => toothTokens(row?.tooth_number || row?.tooth));
  return new Set([...fromField, ...fromLines]);
}

export function serviceNameKey(value) {
  return String(value || '').trim().toLowerCase();
}

/** Open plan for this patient that already covers one of the teeth. */
export function findOpenPlanForTeeth(plans, patientId, teeth) {
  const wanted = new Set((teeth || []).map(String).filter(Boolean));
  if (!wanted.size) return null;
  return (plans || []).find((plan) => {
    if (!planIsOpen(plan)) return false;
    if (patientId && String(plan.patient_id) !== String(patientId)) return false;
    const have = planTeeth(plan);
    for (const tooth of wanted) if (have.has(tooth)) return true;
    return false;
  }) || null;
}

export function lineKey(line) {
  const tooth = toothTokens(line?.tooth_number || line?.tooth)[0] || '';
  return `${tooth}:${serviceNameKey(line?.service_name || line?.name)}`;
}

/** Add lines that are not already on the plan. Returns the merged list and whether it changed. */
export function mergePlanLines(existing = [], incoming = []) {
  const seen = new Set((existing || []).map(lineKey));
  const next = [...(existing || [])];
  let added = 0;
  for (const line of incoming || []) {
    const key = lineKey(line);
    if (!key || key.endsWith(':') || seen.has(key)) continue;
    seen.add(key);
    next.push(line);
    added += 1;
  }
  return { services: next, added };
}
