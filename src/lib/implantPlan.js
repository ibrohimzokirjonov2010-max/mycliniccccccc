// Implant saqlanganda bemorning davolash rejalari ro'yxatida alohida reja ("Implantlar") yaratiladi
// va uning summasi qarz sifatida hisoblanadi. Mavjud mexanizm ishlatiladi: TreatmentPlan + `Linked to Plan: <id>`
// Debt (ToothChartCard / NewPatientFlow bilan bir xil), bemor balansi syncPatientBalance orqali yangilanadi.
// Bir implant = bir reja (xizmat qatorlaridagi implant_id orqali bog'lanadi), shuning uchun qayta saqlash
// yangi reja/qarz yaratmaydi, balki mavjudini yangilaydi.
import { base44 } from '@/api/base44Client';
import { deleteTreatmentPlan, syncPatientBalance } from '@/lib/treatmentDelete';
import {
  IMPLANT_PLAN_DEFAULT_NAME,
  applyLifecycleToLines,
  billedElsewhereTeeth,
  findAdoptableLines,
  findPlanForImplant,
  implantPlanLines,
  implantPlanMarker,
  implantPlanName,
  implantPlanTotal,
  isBackfillEligible,
  isExtraServiceRecord,
  isPlanOptedOut,
  mergeImplantLines,
  pickHostPlan,
  planImplantIds,
  planStatusFromServices,
  planTotalAfterDiscount,
  teethLabel,
} from '@/lib/implantPlanModel';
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
    const hosts = isExtraServiceRecord(implant)
      ? plans
      : plans.filter((plan) => !/complet|yakun|bajaril|tugal/i.test(String(plan?.status || '')));
    existing = pickHostPlan(hosts, implant);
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
  const createPlan = isBackfillEligible(implant) && !isPlanOptedOut(implant?.id);
  return syncImplantPlan(implant, { ...options, createPlan });
}

let backfillRun = null;
const backfillDone = new Set();

/**
 * Mavjud implantlar uchun (PR #50 dan oldin yaratilgan) "Implantlar" rejasi va bog'langan qarzni bir marta,
 * takrorlamasdan yaratadi. Allaqachon rejaga bog'langan implantlarga tegmaydi.
 * Natija: { created, total, errors }
 */
export async function backfillImplantPlans(implants, { patients = [] } = {}) {
  if (backfillRun) await backfillRun.catch(() => {});
  const task = (async () => {
    const result = { created: 0, total: 0, errors: 0, patientIds: [] };
    const candidates = (implants || []).filter((item) => (
      item?.id && !backfillDone.has(String(item.id)) && isBackfillEligible(item) && !isPlanOptedOut(item.id)
      && item.patient_id !== LOCKED_PATIENT
    ));
    if (candidates.length === 0) return result;

    // Bir so'rov bilan barcha rejalar: allaqachon bog'langan implantlar chetlab o'tiladi.
    const allPlans = (await base44.entities.TreatmentPlan.list('-created_date', 3000).catch(() => null)) || [];
    const linked = new Set();
    allPlans.forEach((plan) => planImplantIds(plan).forEach((id) => linked.add(id)));
    const missing = candidates.filter((item) => !linked.has(String(item.id)));
    candidates.filter((item) => linked.has(String(item.id))).forEach((item) => backfillDone.add(String(item.id)));

    // Avval asosiy implantlar (reja yaratadi), keyin qo'shimcha xizmatlar (shu rejaga qo'shiladi).
    missing.sort((a, b) => Number(isExtraServiceRecord(a)) - Number(isExtraServiceRecord(b)));
    const patientsById = new Map((patients || []).map((p) => [String(p.id), p]));
    const touched = new Set();
    for (const item of missing) {
      try {
        const res = await syncImplantPlan(item, {
          createPlan: true,
          onlyIfMissing: true,
          patient: patientsById.get(String(item.patient_id)) || { full_name: item.patient_name || '' },
        });
        backfillDone.add(String(item.id));
        if (res.action === 'created' || (res.action === 'updated' && res.total > 0)) {
          result.created += 1;
          result.total += implantPlanTotal(item);
          touched.add(String(item.patient_id));
        }
      } catch (err) {
        result.errors += 1;
        console.error('Implant plan backfill failed:', item.id, err);
      }
    }
    result.patientIds = [...touched];
    return result;
  })();
  backfillRun = task;
  try {
    return await task;
  } finally {
    if (backfillRun === task) backfillRun = null;
  }
}

export { IMPLANT_PLAN_DEFAULT_NAME };
