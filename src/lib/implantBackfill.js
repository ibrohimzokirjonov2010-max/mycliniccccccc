// Owner preview of implant → treatment-plan backfill. This module does not write.
import { translate } from '../i18n/translate.js';
import { implantPriceBasis } from '../components/implants/implantFactura.js';
import { isTestRecord } from './testRecords.js';
import {
  IMPLANT_PLAN_DEFAULT_NAME,
  applyLifecycleToLines,
  billedElsewhereTeeth,
  findAdoptableLines,
  findPlanForImplant,
  hostPlansFor,
  implantPlanLines,
  implantPlanMarker,
  isExtraServiceRecord,
  isImplantPlanDismissed,
  mergeImplantLines,
  pickHostPlan,
  planTotalAfterDiscount,
  teethLabel,
} from './implantPlanModel.js';

export const BACKFILL_PLAN_LIMIT = 3000;
export const LOCKED_BACKFILL_PATIENT = 'patient-y2ii8ynf2';

export const BACKFILL_SKIP_KEYS = {
  already_linked: 'remaining.implants.backfill.skip.alreadyLinked',
  billed_elsewhere: 'remaining.implants.backfill.skip.billedElsewhere',
  zero_price: 'remaining.implants.backfill.skip.zeroPrice',
  locked_patient: 'remaining.implants.backfill.skip.lockedPatient',
  dismissed: 'remaining.implants.backfill.skip.dismissed',
  incomplete: 'remaining.implants.backfill.skip.incomplete',
  failure: 'remaining.implants.backfill.skip.failure',
  duplicate_tooth: 'remaining.implants.backfill.skip.duplicateTooth',
  needs_review: 'remaining.implants.backfill.skip.needsReview',
};

export function backfillSkipLabel(reason) {
  const key = BACKFILL_SKIP_KEYS[reason];
  return key ? translate(key) : String(reason || '');
}

const num = (value) => Number(value) || 0;

export function canRunImplantBackfill(user) {
  const role = String(user?.role || '').toLowerCase();
  return role === 'owner' || role === 'admin';
}

/** Button on Implantlar. Doctors and a clinic without the implants feature never see it. */
export function implantBackfillVisible(user, implantsEnabled) {
  return Boolean(implantsEnabled) && canRunImplantBackfill(user);
}

/**
 * A failed list is not an empty list. A full page (the 3000 cap) may be missing
 * older plans, so a missing link must not be treated as "create a new one".
 */
export function assessPlanList(plans, { limit = BACKFILL_PLAN_LIMIT, error = null } = {}) {
  if (error) return { ok: false, error: 'failed', plans: null };
  if (!Array.isArray(plans)) return { ok: false, error: 'failed', plans: null };
  if (plans.length >= limit) return { ok: false, error: 'truncated', plans: null };
  return { ok: true, error: null, plans };
}

export function backfillErrorText(error) {
  if (error === 'truncated') {
    return translate('remaining.implants.backfill.errorTruncated');
  }
  if (error === 'forbidden') return translate('remaining.implants.backfill.errorForbidden');
  return translate('remaining.implants.backfill.errorLoad');
}

function clonePlans(plans) {
  return (plans || []).map((plan) => ({
    ...plan,
    services: (plan?.services || []).map((service) => (service && typeof service === 'object' ? { ...service } : service)),
  }));
}

function replacePlan(working, plan) {
  const index = working.findIndex((item) => item?.id === plan.id);
  if (index === -1) working.push(plan);
  else working[index] = plan;
}

function patientNameOf(implant, patientsById) {
  const patient = patientsById.get(String(implant?.patient_id || ''));
  return implant?.patient_name || patient?.full_name || patient?.name || '';
}

function teethOf(implant, lines) {
  const fromLines = teethLabel(lines);
  if (fromLines) return fromLines;
  const raw = implant?.tooth_numbers || implant?.tooth_number || implant?.tooth_id || '';
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean).join(', ');
  return String(raw || '');
}

function emptyPreview(error) {
  return {
    ok: false,
    error,
    rows: [],
    skipped: [],
    review: [],
    amount: 0,
    debtChange: 0,
    plansAfter: null,
  };
}

function skipRow(implant, patientsById, reason, lines) {
  return {
    implantId: implant?.id != null ? String(implant.id) : '',
    patientId: implant?.patient_id != null ? String(implant.patient_id) : '',
    patientName: patientNameOf(implant, patientsById),
    teeth: teethOf(implant, lines || []),
    reason,
  };
}

function removeAdopted(working, adoptable) {
  const grouped = new Map();
  (adoptable || []).forEach((item) => {
    if (!item?.plan?.id) return;
    if (!grouped.has(item.plan.id)) grouped.set(item.plan.id, []);
    grouped.get(item.plan.id).push(item.index);
  });
  let removed = 0;
  for (const [planId, indexes] of grouped) {
    const plan = working.find((item) => item.id === planId);
    if (!plan) continue;
    const drop = new Set(indexes);
    const kept = [];
    (plan.services || []).forEach((service, index) => {
      if (drop.has(index)) removed += num(service?.price ?? service?.cost);
      else kept.push(service);
    });
    if (kept.length === 0) {
      const index = working.findIndex((item) => item.id === planId);
      if (index !== -1) working.splice(index, 1);
      continue;
    }
    const totals = planTotalAfterDiscount(plan, kept);
    replacePlan(working, {
      ...plan,
      services: kept,
      total_price: totals.total,
      discount_amount: totals.discount,
      tooth_number: teethLabel(kept),
    });
  }
  return removed;
}

/**
 * Pure dry-run. `plans` must be the successful, non-truncated list.
 * Returns the rows that would be created or extended, and the rows that are skipped.
 * `plansAfter` is the plan list a successful run would leave behind (no database).
 */
export function previewImplantBackfill(implants, {
  plans,
  patients = [],
  optedOutIds = null,
  limit = BACKFILL_PLAN_LIMIT,
  error = null,
} = {}) {
  const assessed = assessPlanList(plans, { limit, error });
  if (!assessed.ok) return emptyPreview(assessed.error);

  const working = clonePlans(assessed.plans);
  const patientsById = new Map((patients || []).map((patient) => [String(patient.id), patient]));
  const rows = [];
  const skipped = [];
  const review = [];
  const seen = new Set();
  const batchClaimed = new Set();
  const claimTeeth = (list) => {
    (list || []).forEach((line) => {
      String(line?.tooth_number || '').split(/[,\s]+/).filter(Boolean).forEach((tooth) => {
        batchClaimed.add(String(tooth));
      });
    });
  };
  const ordered = [...(implants || [])].sort(
    (a, b) => Number(isExtraServiceRecord(a)) - Number(isExtraServiceRecord(b)),
  );

  for (const implant of ordered) {
    if (!implant?.id) continue;
    const id = String(implant.id);
    if (seen.has(id)) continue;
    seen.add(id);
    const patient = patientsById.get(String(implant.patient_id || ''));
    if (isTestRecord(implant) || isTestRecord(patient)) continue;

    const patientPlans = () => working.filter((plan) => String(plan?.patient_id || '') === String(implant.patient_id || ''));

    if (String(implant.patient_id || '') === LOCKED_BACKFILL_PATIENT) {
      skipped.push(skipRow(implant, patientsById, 'locked_patient'));
      continue;
    }
    if (!implant.patient_id) continue;

    if (findPlanForImplant(patientPlans(), implant.id)) {
      skipped.push(skipRow(implant, patientsById, 'already_linked'));
      continue;
    }
    if (isImplantPlanDismissed(implant, optedOutIds)) {
      skipped.push(skipRow(implant, patientsById, 'dismissed'));
      continue;
    }
    if (implant.needs_fill === true || implant.incomplete_data === true) {
      skipped.push(skipRow(implant, patientsById, 'incomplete'));
      continue;
    }
    const lifecycle = String(implant.lifecycle_status || implant.status || '').toLowerCase();
    if (lifecycle.includes('fail') || lifecycle.includes('muvaffaqiyatsiz')) {
      skipped.push(skipRow(implant, patientsById, 'failure'));
      continue;
    }

    const basis = implantPriceBasis(implant);
    const elsewhere = billedElsewhereTeeth(patientPlans(), implant);
    const extra = isExtraServiceRecord(implant);
    const blockedByBatch = extra ? [] : (basis.teeth || []).filter((tooth) => batchClaimed.has(String(tooth)));
    const lines = implantPlanLines(implant, {
      skipPrimaryTeeth: [...new Set([...elsewhere, ...(extra ? [] : batchClaimed)])],
    });
    const amount = lines.reduce((sum, line) => sum + num(line.price), 0);
    const hosts = hostPlansFor(patientPlans(), implant);
    const host = pickHostPlan(hosts, implant);
    const teeth = teethOf(implant, lines);
    const patientName = patientNameOf(implant, patientsById);

    if (basis.ambiguous) {
      if (amount <= 0) {
        const reason = blockedByBatch.length
          ? 'duplicate_tooth'
          : (elsewhere.length ? 'billed_elsewhere' : 'zero_price');
        skipped.push(skipRow(implant, patientsById, reason, lines));
        continue;
      }
      review.push({
        implantId: id,
        patientId: String(implant.patient_id),
        patientName,
        teeth,
        amount,
        reason: 'needs_review',
        action: 'review',
      });
      claimTeeth(lines);
      continue;
    }

    const emptyReason = blockedByBatch.length
      ? 'duplicate_tooth'
      : (elsewhere.length ? 'billed_elsewhere' : 'zero_price');

    if (!host && amount <= 0) {
      skipped.push(skipRow(implant, patientsById, emptyReason, lines));
      continue;
    }

    if (host) {
      const merged = mergeImplantLines(host.services, lines, implant.id);
      const applied = applyLifecycleToLines(merged, implant.id, implant.lifecycle_status || implant.status || '');
      const before = planTotalAfterDiscount(host, host.services);
      const after = planTotalAfterDiscount(host, applied.services);
      const discount = Math.min(after.discount, before.discount);
      const total = Math.max(0, after.raw - discount);
      const debtChange = total - before.total;
      if (amount <= 0 && debtChange === 0) {
        skipped.push(skipRow(implant, patientsById, emptyReason, lines));
        continue;
      }
      const nextTeeth = teethLabel(applied.services) || teeth;
      replacePlan(working, {
        ...host,
        services: applied.services,
        total_price: total,
        discount_amount: discount,
        tooth_number: nextTeeth,
      });
      rows.push({
        implantId: id,
        patientId: String(implant.patient_id),
        patientName,
        teeth,
        action: 'extend',
        planId: host.id,
        planName: host.name || IMPLANT_PLAN_DEFAULT_NAME,
        amount,
        debtChange,
      });
      claimTeeth(lines);
      continue;
    }

    const adoptable = findAdoptableLines(patientPlans(), implant);
    const removed = removeAdopted(working, adoptable);
    const plan = {
      id: `preview:${id}`,
      name: IMPLANT_PLAN_DEFAULT_NAME,
      patient_id: implant.patient_id,
      patient_name: patientName,
      status: 'planned',
      services: lines,
      total_price: amount,
      discount_percent: 0,
      discount_amount: 0,
      tooth_number: teeth,
      notes: `${implantPlanMarker(id)} Implant rejasi: ${teeth}`,
      created_date: '1970-01-01T00:00:00.000Z',
    };
    working.push(plan);
    rows.push({
      implantId: id,
      patientId: String(implant.patient_id),
      patientName,
      teeth,
      action: 'create',
      planId: null,
      planName: IMPLANT_PLAN_DEFAULT_NAME,
      amount,
      debtChange: amount - removed,
    });
    claimTeeth(lines);
  }

  return {
    ok: true,
    error: null,
    rows,
    skipped,
    review,
    amount: rows.reduce((sum, row) => sum + num(row.amount), 0),
    debtChange: rows.reduce((sum, row) => sum + num(row.debtChange), 0),
    plansAfter: working,
  };
}

/**
 * Confirmed run. Writes only through `syncImplant`, and only for an owner/admin,
 * and only after the plan list loads in full. Patients are handled one at a time.
 */
export async function runConfirmedBackfill({
  actor,
  implants,
  patients = [],
  selectedIds = null,
  loadPlans,
  syncImplant,
  onRow,
} = {}) {
  if (!canRunImplantBackfill(actor)) {
    return { ok: false, error: 'forbidden', wrote: false, results: [] };
  }
  let loaded;
  try {
    loaded = await loadPlans();
  } catch {
    return { ok: false, error: 'failed', wrote: false, results: [] };
  }
  const assessed = loaded && Object.prototype.hasOwnProperty.call(loaded, 'ok')
    ? loaded
    : assessPlanList(loaded?.plans ?? loaded, { error: loaded?.error });
  if (!assessed?.ok) {
    return { ok: false, error: assessed?.error || 'failed', wrote: false, results: [] };
  }
  const preview = previewImplantBackfill(implants, { plans: assessed.plans, patients });
  if (!preview.ok) {
    return { ok: false, error: preview.error, wrote: false, results: [] };
  }
  const wanted = selectedIds == null ? null : new Set([...selectedIds].map(String));
  const todo = preview.rows.filter((row) => !wanted || wanted.has(String(row.implantId)));
  const byPatient = new Map();
  for (const row of todo) {
    const key = String(row.patientId);
    if (!byPatient.has(key)) byPatient.set(key, []);
    byPatient.get(key).push(row);
  }
  const implantById = new Map((implants || []).filter((item) => item?.id).map((item) => [String(item.id), item]));
  const patientById = new Map((patients || []).map((patient) => [String(patient.id), patient]));
  const results = [];
  for (const [patientId, group] of byPatient) {
    for (const row of group) {
      const implant = implantById.get(String(row.implantId));
      if (!implant || isTestRecord(implant) || isTestRecord(patientById.get(patientId))) {
        const blocked = { implantId: row.implantId, ok: false, error: 'skipped', action: 'none' };
        results.push(blocked);
        if (onRow) onRow(blocked);
        continue;
      }
      try {
        const res = await syncImplant(implant, patientById.get(patientId) || { full_name: row.patientName || '' });
        const entry = {
          implantId: row.implantId,
          ok: true,
          action: res?.action || 'none',
          total: num(res?.total),
        };
        results.push(entry);
        if (onRow) onRow(entry);
      } catch (err) {
        const entry = { implantId: row.implantId, ok: false, error: err?.message || 'error', action: 'none' };
        results.push(entry);
        if (onRow) onRow(entry);
      }
    }
  }
  return { ok: true, error: null, wrote: true, results };
}
