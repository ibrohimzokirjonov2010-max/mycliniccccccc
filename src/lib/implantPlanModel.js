// Implant wizard -> alohida davolash rejasi ("Implantlar"). Sof (bazasiz) hisob-kitoblar.
// Reja qatorlari implant tafsilotidagi "Xizmatlar (bog'langan)" jadvali bilan bir xil manbadan olinadi
// (buildLinkedServiceModel), shuning uchun reja summasi va jadval doim mos keladi.
import { buildLinkedServiceModel } from '../components/implants/linkedImplantServices.js';
import { toImplantFdi } from './fdiNotation.js';

export const IMPLANT_PLAN_DEFAULT_NAME = 'Implantlar';

const num = (value) => Number(value) || 0;
const DONE_STATUSES = ['completed', 'bajarildi', 'bajarilgan'];

export function implantPlanMarker(implantId) {
  return `[implant:${implantId}]`;
}

/** Reja qaysi implantlarga bog'langan (xizmat qatorlaridagi implant_id yoki izohdagi belgi). */
export function planImplantIds(plan) {
  const ids = new Set();
  (plan?.services || []).forEach((srv) => {
    if (srv?.implant_id != null && srv.implant_id !== '') ids.add(String(srv.implant_id));
  });
  const notes = String(plan?.notes || '');
  const re = /\[implant:([^\]\s]+)\]/g;
  let match = re.exec(notes);
  while (match) {
    ids.add(match[1]);
    match = re.exec(notes);
  }
  return [...ids];
}

export function isImplantPlan(plan) {
  return planImplantIds(plan).length > 0;
}

export function findPlanForImplant(plans, implantId) {
  if (implantId == null || implantId === '') return null;
  const key = String(implantId);
  return (plans || []).find((plan) => planImplantIds(plan).includes(key)) || null;
}

export function implantPlanName(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim() || IMPLANT_PLAN_DEFAULT_NAME;
}

function isDone(service) {
  return DONE_STATUSES.includes(String(service?.status || '').toLowerCase()) || service?.completed === true;
}

/** Wizard faktura qatorlari -> reja xizmat qatorlari (tish raqami va narx bilan). */
export function implantPlanLines(implant, { skipPrimaryTeeth = [] } = {}) {
  const model = buildLinkedServiceModel(implant);
  const implantId = implant?.id != null ? String(implant.id) : '';
  const skip = new Set((skipPrimaryTeeth || []).map(String));
  const rows = (model.rows || []).filter((row) => !(row.is_primary && skip.has(String(row.tooth_number || ''))));
  return rows.map((row) => {
    const tooth = row.tooth_number ? String(row.tooth_number) : '';
    return {
      service_name: row.service_name,
      tooth_number: tooth,
      tooth,
      price: num(row.price),
      price_source: 'implant',
      status: 'planned',
      category: 'Implant',
      implant_id: implantId,
      implant_row_id: row.id,
      implant_service: row.service_id || '',
      notes: row.notes || '',
    };
  });
}

export function implantPlanTotal(implant) {
  return implantPlanLines(implant).reduce((sum, line) => sum + num(line.price), 0);
}

/** Mavjud rejadagi qatorlarni saqlab (holat, bajarilgan belgisi), shu implantning qatorlarini yangilaydi. */
export function mergeImplantLines(existingServices, newLines, implantId) {
  const key = String(implantId);
  const existing = Array.isArray(existingServices) ? existingServices : [];
  const byRow = new Map();
  const foreignTeeth = new Set();
  existing.forEach((srv) => {
    if (srv && String(srv.implant_id ?? '') === key && srv.implant_row_id) byRow.set(srv.implant_row_id, srv);
    if (!srv || String(srv.implant_id ?? '') === key) return;
    String(srv.tooth_number || '').split(/[,\s]+/).filter(Boolean).forEach((tooth) => {
      const fdi = String(toImplantFdi(tooth) || tooth);
      if (fdi) foreignTeeth.add(fdi);
    });
  });
  const foreign = existing.filter((srv) => !(srv && String(srv.implant_id ?? '') === key));
  const incoming = (newLines || []).filter((line) => {
    const rowId = String(line?.implant_row_id || '');
    const label = String(line?.service_name || '');
    // A crown or other extra on a tooth that already has an implant stays.
    // A second implant on that same tooth does not.
    if (!rowId.startsWith('primary-') || NOT_IMPLANT_RE.test(label) || !IMPLANT_LINE_RE.test(label)) return true;
    const tooth = String(toImplantFdi(line?.tooth_number) || line?.tooth_number || '');
    return !tooth || !foreignTeeth.has(tooth);
  });
  const merged = incoming.map((line) => {
    const prev = byRow.get(line.implant_row_id);
    if (!prev) return line;
    return {
      ...prev,
      ...line,
      status: prev.status || line.status,
      ...(prev.completed ? { completed: true } : {}),
    };
  });
  return [...merged, ...foreign];
}

export function servicesTotal(services) {
  return (services || []).reduce((sum, srv) => {
    if (Array.isArray(srv?.items) && srv.items.length) return sum + servicesTotal(srv.items);
    return sum + num(srv?.price ?? srv?.cost);
  }, 0);
}

/** Chegirma (agar rejada bo'lsa) hisobga olingan reja summasi. */
export function planTotalAfterDiscount(plan, services) {
  const raw = servicesTotal(services);
  const percent = num(plan?.discount_percent);
  const discount = percent > 0 ? Math.floor(raw * percent / 100) : Math.min(num(plan?.discount_amount), raw);
  return { raw, discount, total: Math.max(0, raw - discount) };
}

export function teethLabel(services) {
  const seen = [];
  (services || []).forEach((srv) => {
    String(srv?.tooth_number || '').split(/[,\s]+/).filter(Boolean).forEach((tooth) => {
      if (!seen.includes(tooth)) seen.push(tooth);
    });
  });
  return seen.sort((a, b) => Number(a) - Number(b)).join(', ');
}

export function planStatusFor(services) {
  const list = services || [];
  if (list.length && list.every(isDone)) return 'completed';
  if (list.some(isDone)) return 'in_progress';
  return 'planned';
}

const IMPLANT_LINE_RE = /implant|имплант/i;
const NOT_IMPLANT_RE = /abutment|abatment|abatmen|formik|koronka|karonka|crown|коронк|membran|sinus|suyak|bone/i;

/**
 * Boshqa rejalarda shu tishga allaqachon yozilgan (hali bajarilmagan) "Implant" qatorlari.
 * Ular implant rejasiga ko'chiriladi, aks holda bir narx ikki marta qarz bo'lib qoladi.
 */
export function findAdoptableLines(plans, implant) {
  const primaryTeeth = new Set(
    (buildLinkedServiceModel(implant).rows || [])
      .filter((row) => row.is_primary && row.tooth_number)
      .map((row) => String(row.tooth_number)),
  );
  const taken = new Set();
  const found = [];
  (plans || []).forEach((plan) => {
    if (!plan?.id || isImplantPlan(plan)) return;
    (plan.services || []).forEach((srv, index) => {
      if (!srv || Array.isArray(srv.items) || srv.implant_id || isDone(srv)) return;
      const label = `${srv.service_name || srv.name || ''}`;
      if (!IMPLANT_LINE_RE.test(label) || NOT_IMPLANT_RE.test(label)) return;
      const tooth = String(toImplantFdi(srv.tooth_number ?? srv.tooth_id ?? srv.tooth) || srv.tooth_number || '');
      if (!tooth || !primaryTeeth.has(tooth) || taken.has(tooth)) return;
      taken.add(tooth);
      found.push({ plan, index, tooth });
    });
  });
  return found;
}

// ───────────────────────── Backfill / status / extra-service helpers ─────────────────────────

/** Implant hayot sikli bosqichi: -1 failure, 0 rejada, 1 o'rnatildi, 2 formik/healing, 3 abutment, 4 koronka, 5 tugallangan. */
export function lifecycleRank(raw) {
  const text = String(raw ?? '').toLowerCase();
  if (!text) return 0;
  if (text.includes('fail') || text.includes('muvaffaqiyatsiz')) return -1;
  if (text.includes('tugal') || text.includes('complet') || text.includes('yakun')) return 5;
  if (text.includes('protez') || text.includes('crown') || text.includes('koronka') || text.includes('karonka')) return 4;
  if (text.includes('abutment') || text.includes('abatment')) return 3;
  if (text.includes('formik') || text.includes('fomik') || text.includes('healing')) return 2;
  if (/o.?rnat/.test(text) || text.includes('placed') || text.includes('install')) return 1;
  return 0;
}

const FORMIK_RE = /formik|fomik|healing/i;
const ABUTMENT_RE = /abutment|abatment|abatmen|multi-?unit/i;
const CROWN_LINE_RE = /crown|karonka|koronka|zirkon|zircon|keramika|e-?max|vinir|veneer|toj|коронк/i;

function lineRequiredRank(line) {
  const label = `${line?.service_name || ''} ${line?.implant_service || ''}`;
  if (line?.implant_row_id && String(line.implant_row_id).startsWith('primary-')) return 1;
  if (FORMIK_RE.test(label)) return 2;
  if (ABUTMENT_RE.test(label)) return 3;
  if (CROWN_LINE_RE.test(label)) return 4;
  return 5;
}

/**
 * Implant hayot sikli bosqichiga qarab shu implantning reja qatorlarini "bajarildi" qiladi.
 * Faqat oldinga: bajarilgan qator qaytib "rejada" bo'lmaydi.
 */
export function applyLifecycleToLines(services, implantId, lifecycle) {
  const rank = lifecycleRank(lifecycle);
  const key = String(implantId);
  if (rank < 1) return { services: services || [], changed: false };
  let changed = false;
  const next = (services || []).map((srv) => {
    if (!srv || String(srv.implant_id ?? '') !== key || isDone(srv)) return srv;
    if (rank < lineRequiredRank(srv)) return srv;
    changed = true;
    return { ...srv, status: 'completed', completed: true };
  });
  return { services: next, changed };
}

/** Qatorlar holatidan reja holati. */
export function planStatusFromServices(services) {
  return planStatusFor(services);
}

/**
 * "Qo'shimcha xizmat" yozuvi (karonka, abutment, sinus va h.k.): alohida Implant yozuvi, lekin
 * bemorning mavjud "Implantlar" rejasiga qo'shiladi (yangi reja ochilmaydi).
 */
export function isExtraServiceRecord(implant) {
  const name = String(implant?.service_name || implant?.hizmat_turi || '').trim().toLowerCase();
  if (!name) return false;
  if (/olib|explant|shablon/.test(name)) return true;
  return !name.includes('implant');
}

/** Backfill uchun yaroqlimi: bemor bor, to'ldirilmagan stub emas, failure emas, narxi bor. */
export function isBackfillEligible(implant) {
  if (!implant?.id || !implant?.patient_id) return false;
  if (implant.needs_fill === true || implant.incomplete_data === true) return false;
  if (lifecycleRank(implant.lifecycle_status || implant.status) < 0) return false;
  return implantPlanTotal(implant) > 0;
}

/**
 * Boshqa (implant bo'lmagan) rejalarda shu tish uchun allaqachon BAJARILGAN "Implant" qatori bo'lsa,
 * implant rejasiga asosiy implant qatorini qo'shmaymiz (aks holda bir narx ikki marta hisoblanadi).
 */
function serviceTooth(srv) {
  return String(toImplantFdi(srv?.tooth_number ?? srv?.tooth_id ?? srv?.tooth) || srv?.tooth_number || '');
}

export function billedElsewhereTeeth(plans, implant) {
  const ownId = String(implant?.id || '');
  const primaryTeeth = new Set(
    (buildLinkedServiceModel(implant).rows || [])
      .filter((row) => row.is_primary && row.tooth_number)
      .map((row) => String(row.tooth_number)),
  );
  const result = new Set();
  const claim = (tooth) => {
    if (tooth && primaryTeeth.has(tooth)) result.add(tooth);
  };
  (plans || []).forEach((plan) => {
    if (!plan?.id) return;
    if (isImplantPlan(plan)) {
      // Another implant already on this tooth is not billed again.
      // A crown or other extra is allowed onto that tooth.
      if (isExtraServiceRecord(implant)) return;
      (plan.services || []).forEach((srv) => {
        if (!srv || Array.isArray(srv.items)) return;
        const linked = String(srv.implant_id || '');
        if (linked && linked === ownId) return;
        const label = `${srv.service_name || srv.name || ''}`;
        if (NOT_IMPLANT_RE.test(label) && !IMPLANT_LINE_RE.test(label)) return;
        claim(serviceTooth(srv));
      });
      return;
    }
    (plan.services || []).forEach((srv) => {
      if (!srv || Array.isArray(srv.items) || srv.implant_id) return;
      const label = `${srv.service_name || srv.name || ''}`;
      if (!IMPLANT_LINE_RE.test(label) || NOT_IMPLANT_RE.test(label)) return;
      claim(serviceTooth(srv));
    });
  });
  return [...result];
}

const CLOSED_PLAN_RE = /complet|yakun|bajaril|tugal/i;

/** Extra services may join a finished implant plan. A new implant only joins an open one. */
export function hostPlansFor(plans, implant) {
  const list = plans || [];
  if (isExtraServiceRecord(implant)) return list;
  return list.filter((plan) => !CLOSED_PLAN_RE.test(String(plan?.status || '')));
}

/** Qo'shimcha xizmat qaysi mavjud implant rejasiga qo'shiladi: shu tishli reja, bo'lmasa eng eskisi. */
export function pickHostPlan(plans, implant) {
  const hosts = (plans || [])
    .filter((plan) => plan?.id && isImplantPlan(plan))
    .sort((a, b) => String(a.created_date || '').localeCompare(String(b.created_date || '')));
  if (hosts.length === 0) return null;
  const teeth = new Set(
    (buildLinkedServiceModel(implant).rows || []).map((row) => String(row.tooth_number || '')).filter(Boolean),
  );
  const byTooth = hosts.find((plan) => String(plan.tooth_number || '').split(/[,\s]+/).some((tooth) => teeth.has(tooth)));
  return byTooth || hosts[0];
}

// Foydalanuvchi qarzga yozishni rad etgan implantlar (belgi o'chirilgan yoki reja qo'lda o'chirilgan):
// avtomatik backfill ularga qayta reja ochmaydi. Brauzer bo'yicha saqlanadi.
const OPTOUT_KEY = 'implant_plan_optout_v1';

function readOptOut() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = JSON.parse(localStorage.getItem(OPTOUT_KEY) || '[]');
    return Array.isArray(raw) ? raw.map(String) : [];
  } catch {
    return [];
  }
}

export function isPlanOptedOut(implantId) {
  return implantId != null && readOptOut().includes(String(implantId));
}

export function setPlanOptOut(implantId, optedOut) {
  try {
    if (implantId == null || typeof localStorage === 'undefined') return;
    const key = String(implantId);
    const list = readOptOut().filter((id) => id !== key);
    if (optedOut) list.push(key);
    localStorage.setItem(OPTOUT_KEY, JSON.stringify(list.slice(-2000)));
  } catch {
    /* localStorage mavjud emas */
  }
}

/** Stored on the implant `audit_log` column (already in the schema). No new column. */
export const PLAN_DISMISS_ACTION = 'plan_dismiss';

export function auditLogDismissed(implant) {
  const log = Array.isArray(implant?.audit_log) ? implant.audit_log : [];
  return log.some((entry) => {
    const action = String(entry?.action || '');
    return action === PLAN_DISMISS_ACTION || action === 'plan_optout';
  });
}

/** localStorage opt-out (this browser) or the persisted audit_log flag. */
export function isImplantPlanDismissed(implant, optedOutIds) {
  if (!implant) return false;
  if (optedOutIds && optedOutIds.has(String(implant.id))) return true;
  return isPlanOptedOut(implant.id) || auditLogDismissed(implant);
}

export function appendPlanDismiss(implant, userName, date = new Date().toISOString()) {
  if (!implant || auditLogDismissed(implant)) return implant;
  const log = Array.isArray(implant?.audit_log) ? implant.audit_log : [];
  return {
    ...implant,
    audit_log: [...log, { date, user: userName || 'owner', action: PLAN_DISMISS_ACTION }],
  };
}
