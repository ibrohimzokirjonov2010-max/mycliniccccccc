/**
 * Bemorlar ro'yxati qarzi — bemor kartasi va Qarzlar sahifasi bilan bir xil ledger.
 * `patients.total_debt` faqat shu bemorda to'lov ham, qabul qilingan reja ham
 * bo'lmasa ishlatiladi. Qisman to'lov oynasi saqlangan qarzni almashtirmaydi.
 */
import { computePatientBalances, ledgerForPatient } from './paymentDebt.js';
import { uniqueTreatmentPlans } from './treatmentPlanCount.js';
import { formatClinicMoney } from './currencyLabel.js';

function uiLanguage() {
  try {
    return (typeof localStorage !== 'undefined' && localStorage.getItem('app_language')) || 'uz';
  } catch {
    return 'uz';
  }
}

function debtPrefix(language) {
  if (language === 'ru') return 'Долг';
  if (language === 'en') return 'Debt';
  return 'Qarz';
}

function moneySuffix(language) {
  if (language === 'ru') return 'сум';
  if (language === 'en') return 'UZS';
  return "so'm";
}

export const PATIENT_LIST_PAGE = 500;
export const PATIENT_LIST_MAX_ROWS = 20000;

export async function listAllEntityRows(entity, orderBy = '-created_date', pageSize = PATIENT_LIST_PAGE) {
  if (!entity?.list) return [];
  const rows = [];
  for (let offset = 0; offset < PATIENT_LIST_MAX_ROWS; offset += pageSize) {
    const page = await entity.list(orderBy, pageSize, offset);
    const batch = Array.isArray(page) ? page : [];
    rows.push(...batch);
    if (batch.length < pageSize) return rows;
  }
  return rows;
}

export function ledgerDebtByPatient(payments, plans) {
  const { totals } = computePatientBalances(payments || [], uniqueTreatmentPlans(plans || []));
  const byPatient = {};
  for (const [patientId, row] of Object.entries(totals || {})) {
    byPatient[patientId] = Math.max(0, Number(row?.currentDebt) || 0);
  }
  return byPatient;
}

/**
 * Ro'yxatdagi qarz. Ledger qatori bor bemorda saqlangan `total_debt` e'tiborsiz.
 * Ledger hali yuklanmagan bo'lsa, saqlangan qiymat vaqtincha ko'rinadi.
 */
export function listDebtForPatient(patient, debtById, { ledgerReady = true } = {}) {
  const id = patient?.id;
  if (ledgerReady && id && debtById && Object.prototype.hasOwnProperty.call(debtById, id)) {
    return Math.max(0, Number(debtById[id]) || 0);
  }
  if (ledgerReady && id) {
    return Math.max(0, Number(patient?.total_debt) || 0);
  }
  return Math.max(0, Number(patient?.total_debt) || 0);
}

export function applyListDebt(patients, debtById, options) {
  return (patients || []).map((patient) => ({
    ...patient,
    total_debt: listDebtForPatient(patient, debtById, options),
  }));
}

export function summarizeListDebt(patients, debtById, options) {
  let totalDebt = 0;
  let debtorCount = 0;
  const byPatient = {};
  for (const patient of patients || []) {
    if (!patient?.id) continue;
    const debt = listDebtForPatient(patient, debtById, options);
    byPatient[patient.id] = debt;
    if (debt <= 0) continue;
    totalDebt += debt;
    debtorCount += 1;
  }
  return { totalDebt, debtorCount, byPatient };
}

/** Kartadagi `ledgerForPatient` bilan bir xil qarz. Testlar shu juftlikni solishtiradi. */
export function listDebtMatchesDetail(payments, plans, patientId) {
  const listDebt = ledgerDebtByPatient(payments, plans)[patientId] ?? 0;
  const detailDebt = ledgerForPatient(payments, uniqueTreatmentPlans(plans || []), patientId).debt;
  return { listDebt, detailDebt, match: listDebt === detailDebt };
}

/** 0 qarz bo'sh qator. Aks holda `Qarz: 3 920 000 so'm`. Yaxlit `mln` yo'q. */
export function formatPatientListDebt(amount, language = uiLanguage()) {
  const value = Math.max(0, Number(amount) || 0);
  if (value <= 0) return '';
  return `${debtPrefix(language)}: ${formatClinicMoney(value, moneySuffix(language))}`;
}
