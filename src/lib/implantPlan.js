// Implant saqlanganda bemorning davolash rejalari ro'yxatida alohida reja ("Implantlar") yaratiladi
// va uning summasi qarz sifatida hisoblanadi. Mavjud mexanizm ishlatiladi: TreatmentPlan + `Linked to Plan: <id>`
// Debt (ToothChartCard / NewPatientFlow bilan bir xil), bemor balansi syncPatientBalance orqali yangilanadi.
// Bir implant = bir reja (xizmat qatorlaridagi implant_id orqali bog'lanadi), shuning uchun qayta saqlash
// yangi reja/qarz yaratmaydi, balki mavjudini yangilaydi.
import { base44 } from '@/api/base44Client';
import { readAuthSession } from '@/api/supabaseClient';
import { deleteTreatmentPlan, syncPatientBalance } from '@/lib/treatmentDelete';
import {
  IMPLANT_PLAN_DEFAULT_NAME,
  applyLifecycleToLines,
  billedElsewhereTeeth,
  findAdoptableLines,
  findPlanForImplant,
  hostPlansFor,
  implantPlanLines,
  implantPlanMarker,
  implantPlanName,
  isBackfillEligible,
  isImplantPlanDismissed,
  mergeImplantLines,
  pickHostPlan,
  planStatusFromServices,
  planTotalAfterDiscount,
  teethLabel,
} from '@/lib/implantPlanModel';
import { BACKFILL_PLAN_LIMIT, assessPlanList, previewImplantBackfill, runConfirmedBackfill } from '@/lib/implantBackfill';
import { tashkentToday } from '@/lib/clinicTime';

const LOCKED_PATIENT = 'patient-y2ii8ynf2';
const today = () => tashkentToday();

// Bir bemor bo'yicha sinxronlash ketma-ket bajariladi (ro'yxat, tafsilot va profil bir vaqtda ochilganda
// bir implant uchun ikki reja/qarz yaratilib ketmasligi uchun).
const patientQueues = new Map();
function withPatientLock(patientId, task) {
  const key = String(patientId || '');
  const prev = patientQueues.get(key) || Promise.resolve();
  const run = prev.catch(() => {}).then(task);
  const tail = run.catch(() => {});
  patientQueues.set(key, tail);
  tail.then(() => { if (patientQueues.get(key) === tail) patientQueues.delete(key); });
  return run;
}

export async function loadPatientPlans(patientId) {
  if (!patientId) return [];
  return (await base44.entities.TreatmentPlan.filter({ patient_id: patientId }, '-created_date', 200).catch(() => [])) || [];
}

async function planDebts(patientId, planId, cache) {
  if (cache && !cache.payments) {
    cache.payments = (await base44.entities.Payment.filter({ patient_id: patientId }, '-date', 5000).catch(() => [])) || [];
  }
  const payments = cache
    ? cache.payments
    : ((await base44.entities.Payment.filter({ patient_id: patientId }, '-date', 5000).catch(() => [])) || []);
  return (payments || []).filter((p) => (
    String(p.type || '').toLowerCase() === 'debt'
    && (String(p.notes || '').includes(planId) || p.plan_id === planId)
  ));
}

/** Rejaga bog'langan bitta Debt yozuvi: summa o'zgarsa yangilanadi, 0 bo'lsa o'chadi, yo'q bo'lsa yaratiladi. */
function rememberPayment(cache, row) {
  if (!cache || !row) return;
  const list = cache.payments || [];
  const idx = list.findIndex((item) => item?.id && row.id && item.id === row.id);
  if (idx === -1) cache.payments = [row, ...list];
  else cache.payments = list.map((item, i) => (i === idx ? { ...item, ...row } : item));
}

async function upsertPlanDebt({ plan, patient, total, doctor, teeth, cache }) {
  const debts = await planDebts(plan.patient_id, plan.id, cache);
  if (total <= 0) {
    await Promise.all(debts.map((debt) => base44.entities.Payment.delete(debt.id)));
    if (cache?.payments) {
      const gone = new Set(debts.map((debt) => debt.id));
      cache.payments = cache.payments.filter((row) => !gone.has(row.id));
    }
    return;
  }
  if (debts.length === 0) {
    const created = await base44.entities.Payment.create({
      patient_id: plan.patient_id,
      patient_name: patient?.full_name || plan.patient_name || '',
      doctor_id: doctor?.id || plan.doctor_id || '',
      type: 'Debt',
      category: `Reja: ${teeth}`,
      amount: total,
      method: '—',
      date: today(),
      notes: `Linked to Plan: ${plan.id}`,
    });
    rememberPayment(cache, created || {
      patient_id: plan.patient_id,
      type: 'Debt',
      amount: total,
      notes: `Linked to Plan: ${plan.id}`,
    });
    return;
  }
  const [keep, ...extra] = debts;
  if (Number(keep.amount) !== total) {
    await base44.entities.Payment.update(keep.id, { amount: total });
    rememberPayment(cache, { ...keep, amount: total });
  }
  if (extra.length) {
    await Promise.all(extra.map((dup) => base44.entities.Payment.delete(dup.id)));
    if (cache?.payments) {
      const gone = new Set(extra.map((dup) => dup.id));
      cache.payments = cache.payments.filter((row) => !gone.has(row.id));
    }
  }
}

/** Boshqa rejadan implant qatorini olib tashlaydi (qarz ham shunga kamayadi). */
async function detachLine({ plan, index, patient }) {
  const services = (plan.services || []).filter((_, i) => i !== index);
  if (services.length === 0) {
    await deleteTreatmentPlan(plan);
    return;
  }
  const { discount, total } = planTotalAfterDiscount(plan, services);
  const teeth = teethLabel(services);
  await base44.entities.TreatmentPlan.update(plan.id, {
    services,
    total_price: total,
    discount_amount: discount,
    tooth_number: teeth,
    paid_amount: Math.min(Number(plan.paid_amount) || 0, total),
  });
  await upsertPlanDebt({ plan, patient, total, doctor: null, teeth });
}

/**
 * Implantni bemor rejasi bilan moslaydi.
 * - reja yo'q va createPlan=true: yangi alohida reja + Debt yaratadi;
 * - reja bor: qatorlar/summa/Debt yangilanadi (qulflangan bo'lsa ham: bu implantning o'z rejasi), nom ixtiyoriy o'zgaradi.
 * Natija: { action: 'created' | 'updated' | 'none', plan, total, adopted }
 */
export function syncImplantPlan(implant, options = {}) {
  const patientId = implant?.patient_id;
  if (!implant?.id || !patientId || patientId === LOCKED_PATIENT) {
    return Promise.resolve({ action: 'none', plan: null, total: 0, adopted: 0 });
  }
  return withPatientLock(patientId, () => syncImplantPlanLocked(implant, options));
}

const lifecycleOf = (implant) => implant?.lifecycle_status || implant?.status || '';

async function syncImplantPlanLocked(implant, { planName, createPlan = true, onlyIfMissing = false, doctor = null, patient = null } = {}) {
  const patientId = implant.patient_id;
  const plans = await loadPatientPlans(patientId);
  const cache = { payments: null, plans };
  let existing = findPlanForImplant(plans, implant.id);
  if (existing && onlyIfMissing) return { action: 'exists', plan: existing, total: Number(existing.total_price) || 0, adopted: 0 };
  const ownPlan = !!existing;

  // Boshqa rejada allaqachon bajarilgan shu tish implanti bo'lsa, asosiy implant qatori qayta qo'shilmaydi.
  const lines = implantPlanLines(implant, { skipPrimaryTeeth: billedElsewhereTeeth(plans, implant) });

  // implant-plan-accumulate-v1: yangi implant holati (case B) ham, qo'shimcha xizmat ham bemorning
  // ochiq "Implantlar" rejasiga qo'shiladi (A + B bitta reja va bitta qarzda yig'iladi). Har bir holat
  // qatorlari implant_id bilan ajralib turadi, shuning uchun bir-birini o'chirmaydi.
  if (!existing && createPlan) {
    existing = pickHostPlan(hostPlansFor(plans, implant), implant);
  }

  if (!existing) {
    const rawTotal = lines.reduce((sum, line) => sum + (Number(line.price) || 0), 0);
    if (!createPlan || lines.length === 0 || rawTotal <= 0) return { action: 'none', plan: null, total: rawTotal, adopted: 0 };

    // Shu tishga boshqa rejada yozilgan "Implant" qatori bo'lsa - u shu rejaga ko'chadi (ikki marta qarz bo'lmasin).
    const adoptable = findAdoptableLines(plans, implant);
    const byPlan = new Map();
    adoptable.forEach((item) => {
      if (!byPlan.has(item.plan.id)) byPlan.set(item.plan.id, { plan: item.plan, indexes: [] });
      byPlan.get(item.plan.id).indexes.push(item.index);
    });
    for (const { plan: other, indexes } of byPlan.values()) {
      const kept = (other.services || []).filter((_, i) => !indexes.includes(i));
      if (kept.length === 0) {
        await deleteTreatmentPlan(other);
      } else {
        const { discount, total } = planTotalAfterDiscount(other, kept);
        const teeth = teethLabel(kept);
        await base44.entities.TreatmentPlan.update(other.id, {
          services: kept,
          total_price: total,
          discount_amount: discount,
          tooth_number: teeth,
          paid_amount: Math.min(Number(other.paid_amount) || 0, total),
        });
        await upsertPlanDebt({ plan: other, patient, total, doctor: null, teeth, cache });
      }
    }

    const name = implantPlanName(planName);
    const teeth = teethLabel(lines);
    const lifecycle = applyLifecycleToLines(lines, implant.id, lifecycleOf(implant));
    const plan = await base44.entities.TreatmentPlan.create({
      name,
      patient_id: patientId,
      patient_name: patient?.full_name || implant.patient_name || '',
      doctor_id: doctor?.id || implant.doctor_id || '',
      doctor_name: doctor?.name || implant.doctor || '',
      status: planStatusFromServices(lifecycle.services),
      priority: 'medium',
      tooth_number: teeth,
      services: lifecycle.services,
      total_price: rawTotal,
      discount_percent: 0,
      discount_amount: 0,
      notes: `${implantPlanMarker(implant.id)} Implant rejasi: ${teeth}`,
      installment_plan: null,
    });
    if (!plan?.id) throw new Error('Implant rejasi yaratilmadi');
    await upsertPlanDebt({ plan, patient, total: rawTotal, doctor, teeth, cache });
    cache.plans = [...(cache.plans || []), plan];
    await syncPatientBalance(patientId, cache);
    return { action: 'created', plan, total: rawTotal, adopted: adoptable.length };
  }

  const lifecycle = applyLifecycleToLines(
    mergeImplantLines(existing.services, lines, implant.id),
    implant.id,
    lifecycleOf(implant),
  );
  const services = lifecycle.services;
  // Chegirma faqat rejaning o'z (avvaldan bor) qatorlariga tegishli: yangi qo'shilgan implant qatorlariga avtomatik o'tmaydi.
  const before = planTotalAfterDiscount(existing, existing.services);
  const after = planTotalAfterDiscount(existing, services);
  const discount = Math.min(after.discount, before.discount);
  const total = Math.max(0, after.raw - discount);
  const teeth = teethLabel(services);
  const patch = {
    services,
    total_price: total,
    discount_amount: discount,
    tooth_number: teeth,
    paid_amount: Math.min(Number(existing.paid_amount) || 0, total),
  };
  if (lifecycle.changed) patch.status = planStatusFromServices(services);
  if (ownPlan && planName != null && String(planName).trim()) patch.name = implantPlanName(planName);
  const plan = await base44.entities.TreatmentPlan.update(existing.id, patch);
  const merged = { ...existing, ...patch, ...(plan && typeof plan === 'object' ? plan : {}), id: existing.id };
  cache.plans = (cache.plans || []).map((row) => (row.id === merged.id ? merged : row));
  await upsertPlanDebt({ plan: merged, patient, total, doctor, teeth, cache });
  await syncPatientBalance(patientId, cache);
  return { action: 'updated', plan: merged, total, adopted: 0 };
}

/** Implant o'chirilganda uning rejasi va qarzi ham olib tashlanadi (boshqa qatorlar saqlanadi). */
export async function removeImplantPlan(implant) {
  const patientId = implant?.patient_id;
  if (!implant?.id || !patientId || patientId === LOCKED_PATIENT) return false;
  const plans = await loadPatientPlans(patientId);
  const plan = findPlanForImplant(plans, implant.id);
  if (!plan) return false;
  const key = String(implant.id);
  const rest = (plan.services || []).filter((srv) => String(srv?.implant_id ?? '') !== key);
  if (rest.length === 0) {
    await deleteTreatmentPlan(plan);
    return true;
  }
  const { discount, total } = planTotalAfterDiscount(plan, rest);
  const teeth = teethLabel(rest);
  await base44.entities.TreatmentPlan.update(plan.id, {
    services: rest,
    total_price: total,
    discount_amount: discount,
    tooth_number: teeth,
    paid_amount: Math.min(Number(plan.paid_amount) || 0, total),
  });
  await upsertPlanDebt({ plan, patient: null, total, doctor: null, teeth });
  await syncPatientBalance(patientId);
  return true;
}

/** Implant rejasi nomini o'zgartirish: reja qulflangan bo'lsa ham ruxsat etiladi (faqat nom). */
export async function renameImplantPlan(plan, name) {
  if (!plan?.id) throw new Error('missing-plan');
  const next = implantPlanName(name);
  await base44.entities.TreatmentPlan.update(plan.id, { name: next });
  return next;
}

/**
 * Avtomatik sinxronlash (ro'yxat/tafsilot/profil/qo'shimcha xizmat/status): implant yaroqli bo'lsa va foydalanuvchi
 * qarzga yozishni rad etmagan bo'lsa, reja yo'q bo'lganda yaratadi; bor bo'lsa yangilaydi.
 */
export function autoSyncImplantPlan(implant, options = {}) {
  const createPlan = isBackfillEligible(implant) && !isImplantPlanDismissed(implant);
  return syncImplantPlan(implant, { ...options, createPlan });
}

/** Full plan list, or a hard stop. A thrown or unsigned list is never "no plans". */
export async function loadPlansForBackfill(listFn) {
  const list = listFn || (async (order, limit) => {
    const session = await readAuthSession();
    if (!session) throw new Error('no-session');
    return base44.entities.TreatmentPlan.list(order, limit);
  });
  try {
    const plans = await list('-created_date', BACKFILL_PLAN_LIMIT);
    return assessPlanList(plans, { limit: BACKFILL_PLAN_LIMIT });
  } catch {
    return { ok: false, error: 'failed', plans: null };
  }
}

/**
 * Writes only the ticked preview rows, and only for an owner or admin.
 * Reloads treatment plans first. A failed or truncated list creates nothing.
 */
export function executeConfirmedBackfill({ actor, implants, patients = [], selectedIds = null, onRow } = {}) {
  return runConfirmedBackfill({
    actor,
    implants,
    patients,
    selectedIds,
    onRow,
    loadPlans: () => loadPlansForBackfill(),
    syncImplant: (implant, patient) => syncImplantPlan(implant, {
      createPlan: true,
      onlyIfMissing: true,
      patient,
    }),
  });
}

/**
 * Viewing a page must not call this. Without `confirmed` and an owner/admin actor
 * it returns the dry-run and writes nothing. The Implantlar dialog is the entry point.
 */
export async function backfillImplantPlans(implants, { patients = [], actor = null, confirmed = false, selectedIds = null } = {}) {
  if (!confirmed) {
    const loaded = await loadPlansForBackfill();
    if (!loaded.ok) {
      return { ok: false, error: loaded.error, created: 0, total: 0, errors: 0, rows: [], wrote: false };
    }
    const preview = previewImplantBackfill(implants, { plans: loaded.plans, patients });
    return { ...preview, created: 0, total: 0, errors: 0, wrote: false };
  }
  const result = await executeConfirmedBackfill({ actor, implants, patients, selectedIds });
  const created = (result.results || []).filter((row) => row.ok && (row.action === 'created' || row.action === 'updated')).length;
  return {
    ...result,
    created,
    total: (result.results || []).reduce((sum, row) => sum + (Number(row.total) || 0), 0),
    errors: (result.results || []).filter((row) => !row.ok).length,
  };
}

export { IMPLANT_PLAN_DEFAULT_NAME };
