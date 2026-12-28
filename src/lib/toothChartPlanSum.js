/**
 * Tooth-chart plan lines and the open-plan sum shown as REJA SUMMASI.
 * A case-level implant line stores an empty tooth. That line is counted once,
 * not copied onto every tooth listed on the plan.
 */
import { jawMarkForService } from './jawServices.js';

const DONE = new Set(['completed', 'bajarildi', 'bajarilgan', 'paid', 'done', 'yakunlangan', 'yakunlandi']); // i18n-allow: stored clinical status

export function isChartDoneStatus(status) {
  return DONE.has(String(status || '').toLowerCase().trim());
}

export function chartServiceIsDone(svc, plan) {
  if (svc?.completed === true) return true;
  if (isChartDoneStatus(svc?.status) || isChartDoneStatus(svc?.payment_status)) return true;
  if (svc?.status || svc?.payment_status) return false;
  return isChartDoneStatus(plan?.status);
}

/** Own tooth text. An explicit empty tooth stays empty and does not inherit the plan list. */
export function ownServiceTooth(service) {
  if (!service || typeof service !== 'object') return undefined;
  for (const key of ['tooth_number', 'tooth_id', 'tooth']) {
    if (!Object.prototype.hasOwnProperty.call(service, key)) continue;
    const value = service[key];
    if (value == null) continue;
    const text = String(value).trim();
    return text;
  }
  return undefined;
}

export function resolvePlanServiceTooth(service, plan) {
  const own = ownServiceTooth(service);
  if (own !== undefined) return own;
  return String(plan?.tooth_number || '').trim();
}

export function flattenPlanServices(plan) {
  const raw = Array.isArray(plan?.services) ? plan.services : [];
  const rows = [];
  if (!raw.length) {
    if (plan?.tooth_number || plan?.name) {
      rows.push({
        service_name: plan.name || plan.title || '',
        status: plan.status,
        price: plan.total_price,
        tooth_number: plan.tooth_number,
        notes: plan.notes,
        category: plan.category,
        path: null,
      });
    }
    return rows;
  }
  raw.forEach((item, parent) => {
    if (item && Array.isArray(item.items)) {
      item.items.forEach((svc, itemIndex) => {
        const merged = {
          ...svc,
          tooth_number: svc.tooth_number ?? svc.tooth_id ?? svc.tooth ?? item.tooth_number ?? item.tooth_id ?? item.tooth,
          tooth: svc.tooth ?? item.tooth,
          tooth_id: svc.tooth_id ?? item.tooth_id,
        };
        rows.push({
          ...merged,
          service_name: svc.service_name || svc.name || item.service_name || plan.name,
          tooth_number: resolvePlanServiceTooth(merged, plan),
          status: svc.status || item.status,
          payment_status: svc.payment_status || item.payment_status,
          price: svc.price ?? item.price,
          notes: svc.notes || item.notes || '',
          category: svc.category || item.category || plan.category,
          path: { parent, item: itemIndex },
        });
      });
      return;
    }
    if (!item) return;
    rows.push({
      ...item,
      service_name: item.service_name || item.name || plan.name,
      tooth_number: resolvePlanServiceTooth(item, plan),
      category: item.category || plan.category,
      notes: item.notes || '',
      path: { parent, item: null },
    });
  });
  return rows;
}

function linePrice(svc) {
  return Number(svc?.price || svc?.cost || 0) || 0;
}

/**
 * Open case-level plan lines: no tooth of their own, and not a jaw service
 * already expanded onto the chart. Each line is added once.
 */
export function caseLevelOpenPlanSum(plans) {
  let sum = 0;
  for (const plan of plans || []) {
    for (const svc of flattenPlanServices(plan)) {
      if (chartServiceIsDone(svc, plan)) continue;
      if (jawMarkForService(svc, plan)) continue;
      if (resolvePlanServiceTooth(svc, plan)) continue;
      sum += linePrice(svc);
    }
  }
  return sum;
}

/**
 * REJA SUMMASI: open charges already placed on chart teeth, plus each
 * case-level line once. Jaw charge keys stay deduped by the caller.
 */
export function toothChartPlannedSum(plans, toothOpenSum) {
  return (Number(toothOpenSum) || 0) + caseLevelOpenPlanSum(plans);
}
