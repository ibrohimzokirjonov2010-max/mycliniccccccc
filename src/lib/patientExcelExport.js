import { appointmentStatusLabel } from '@/lib/appointmentStatus';
/**
 * patientExcelExport.js
 * Utility to export complete patient EHR data to Excel (.csv with UTF-8 BOM).
 */
import { patientGenderLabel } from '@/lib/patientGender';
import { tashkentToday } from '@/lib/clinicTime';
import { formatPatientPayMethod } from '@/lib/patientPayMethods';
import { translate, currentLanguage } from '../i18n/translate.js';

function excelLocale(language) {
  if (language === 'ru') return 'ru-RU';
  if (language === 'en') return 'en-GB';
  return 'uz-UZ';
}

export function exportPatientToExcel({
  patient,
  plans = [],
  payments = [],
  appointments = [],
  doctors = [],
  card043Data = {},
  totalPaid = 0,
  totalDebt = 0,
  toothRecords = [],
}) {
  if (!patient) return;

  const language = currentLanguage();
  const locale = excelLocale(language);
  const t = (key, params) => translate(key, params, language);

  const sanitize = (val) => {
    if (val === null || val === undefined) return '';
    return String(val).replace(/"/g, '""').replace(/\r?\n/g, ' ');
  };

  const lines = [];

  // Helper to push section header
  const addSection = (title) => {
    lines.push('');
    lines.push(`"════════════════════════════════════════════════════════════════════════════════"`);
    lines.push(`"${title.toUpperCase()}"`);
    lines.push(`"════════════════════════════════════════════════════════════════════════════════"`);
  };

  // 1. HEADER & META
  lines.push(`"${t('patients.excel.title')}"`);
  lines.push(`"${t('patients.excel.exportedAt')}","${new Date().toLocaleDateString(locale)} ${new Date().toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}"`);

  // 2. Patient passport
  addSection(t('patients.excel.sectionPassport'));
  lines.push(`"${t('patients.excel.colNo')}","${t('patients.excel.colMetric')}","${t('patients.excel.colValue')}"`);
  
  const birthYear = patient.birth_date ? new Date(patient.birth_date).getFullYear() : null;
  const age = birthYear ? (new Date().getFullYear() - birthYear) : '—';
  const genderLabel = patientGenderLabel(patient.gender, language) || '—';
  const mainDoc = doctors.find(d => d.id === patient.main_treatment_provider || d.id === patient.created_by_id)?.name || patient.main_treatment_provider || t('patients.excel.unassigned');

  const passportRows = [
    ["1", t('patients.excel.fullName'), patient.full_name || '—'],
    ["2", t('patients.excel.phone'), patient.phone ? `+998 ${patient.phone.replace(/\D/g, '').slice(-9)}` : '—'],
    ["3", t('patients.excel.birthDate'), patient.birth_date || '—'],
    ["4", t('patients.excel.age'), t('patients.excel.ageYears', { age })],
    ["5", t('patients.excel.gender'), genderLabel],
    ["6", t('patients.excel.address'), patient.address || '—'],
    ["7", t('patients.excel.status'), patient.status || t('patients.excel.statusActive')],
    ["8", t('patients.excel.assignedDoctor'), mainDoc],
    ["9", t('patients.excel.registeredAt'), patient.created_date ? new Date(patient.created_date).toLocaleDateString(locale) : '—'],
    ["10", t('patients.excel.telegramStatus'), patient.telegram_chat_id ? t('patients.excel.telegramLinked') : t('patients.excel.telegramUnlinked')],
    ["11", t('patients.excel.medicalNote'), patient.notes || patient.important_info || '—'],
  ];

  passportRows.forEach(r => {
    lines.push(`"${r[0]}","${sanitize(r[1])}","${sanitize(r[2])}"`);
  });

  // 3. Financial balance
  addSection(t('patients.excel.sectionFinance'));
  lines.push(`"${t('patients.excel.colNo')}","${t('patients.excel.colMetric')}","${t('patients.excel.colAmount')}","${t('patients.excel.colNote')}"`);
  
  const totalPlansPrice = plans.reduce((sum, p) => sum + (Number(p.total_price) || 0), 0);
  const paidPct = totalPlansPrice > 0 ? Math.min(100, Math.round((totalPaid / totalPlansPrice) * 100)) : (totalPaid > 0 ? 100 : 0);

  const financeRows = [
    ["1", t('patients.excel.plansTotal'), totalPlansPrice, t('patients.excel.plansCount', { count: plans.length })],
    ["2", t('patients.excel.totalPaid'), totalPaid, t('patients.excel.paidShare', { pct: paidPct })],
    ["3", t('patients.excel.remainingDebt'), totalDebt, totalDebt > 0 ? t('patients.excel.hasDebt') : t('patients.excel.noDebt')],
    ["4", t('patients.excel.paymentsCount'), payments.length, t('patients.excel.successfulTx')],
  ];

  financeRows.forEach(r => {
    lines.push(`"${r[0]}","${sanitize(r[1])}",${r[2]},"${sanitize(r[3])}"`);
  });

  // 4. Tooth chart
  addSection(t('patients.excel.sectionTeeth'));
  lines.push(`"${t('patients.excel.colFdi')}","${t('patients.excel.colJaw')}","${t('patients.excel.colDiagnosis')}","${t('patients.excel.colCode')}","${t('patients.excel.colExtraNote')}"`);
  
  const toothFdiList = [
    18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28,
    38, 37, 36, 35, 34, 33, 32, 31, 41, 42, 43, 44, 45, 46, 47, 48
  ];

  const getToothLocation = (fdi) => {
    const num = Number(fdi);
    if (num >= 11 && num <= 18) return t('patients.excel.jawUpperRight');
    if (num >= 21 && num <= 28) return t('patients.excel.jawUpperLeft');
    if (num >= 31 && num <= 38) return t('patients.excel.jawLowerLeft');
    if (num >= 41 && num <= 48) return t('patients.excel.jawLowerRight');
    return t('patients.excel.jaw');
  };

  const getToothStatusLabel = (code) => {
    const map = {
      'C': t('patients.excel.statusC'),
      'P': t('patients.excel.statusP'),
      'Pt': t('patients.excel.statusPt'),
      'R': t('patients.excel.statusR'),
      'A': t('patients.excel.statusA'),
      'F': t('patients.excel.statusF'),
      'K': t('patients.excel.statusK'),
      'V': t('patients.excel.statusV'),
      'I': t('patients.excel.statusI'),
      'H': t('patients.excel.statusH'),
      'N': t('patients.excel.statusN'),
    };
    return map[code] || code || t('patients.excel.healthy');
  };

  toothFdiList.forEach(fdi => {
    const code = card043Data?.toothStatus?.[fdi] || 'N';
    const loc = getToothLocation(fdi);
    const label = getToothStatusLabel(code);
    lines.push(`"${fdi}","${sanitize(loc)}","${sanitize(label)}","${sanitize(code)}",""`);
  });

  // 5. Treatment plans
  addSection(t('patients.excel.sectionPlans'));
  lines.push(`"${t('patients.excel.colNo')}","${t('patients.excel.colPlanName')}","${t('patients.excel.colTeeth')}","${t('patients.excel.colServiceCount')}","${t('patients.excel.colDoctor')}","${t('patients.excel.colPrice')}","${t('patients.excel.colPlanStatus')}","${t('patients.excel.colCreated')}"`);
  
  if (plans.length === 0) {
    lines.push(`"—","${t('patients.excel.noPlans')}","—","0","—",0,"—","—"`);
  } else {
    plans.forEach((p, idx) => {
      const docName = doctors.find(d => d.id === p.doctor_id || d.id === p.doctor)?.name || p.doctor_name || '—';
      const sCount = Array.isArray(p.services) ? p.services.length : (p.services_count || 0);
      const toothNum = p.tooth_number ? `#${p.tooth_number}` : (p.tooth_numbers ? p.tooth_numbers.join(', ') : t('patients.excel.toothGeneral'));
      const statusLabel = 
        // i18n-allow: stored clinical status
        p.status === 'completed' || p.status === 'bajarildi' ? t('patients.excel.planCompleted') :
        // i18n-allow: stored clinical status
        p.status === 'in_progress' || p.status === 'jarayonda' ? t('patients.excel.planInProgress') :
        t('patients.excel.planPlanned');
      const createdStr = p.created_date ? new Date(p.created_date).toLocaleDateString(locale) : (p.date || '—');

      lines.push(`"${idx + 1}","${sanitize(p.name || t('patients.excel.planFallback'))}","${sanitize(toothNum)}",${sCount},"${sanitize(docName)}",${Number(p.total_price) || 0},"${sanitize(statusLabel)}","${sanitize(createdStr)}"`);
    });
  }

  // 6. Payments
  addSection(t('patients.excel.sectionPayments'));
  lines.push(`"${t('patients.excel.colNo')}","${t('patients.excel.colDateTime')}","${t('patients.excel.colType')}","${t('patients.excel.colMethod')}","${t('patients.excel.colPayAmount')}","${t('patients.excel.colCategory')}","${t('patients.excel.colCashier')}"`);
  
  if (payments.length === 0) {
    lines.push(`"—","${t('patients.excel.noPayments')}","—","—",0,"—","—"`);
  } else {
    payments.forEach((pm, idx) => {
      const dateStr = pm.date ? new Date(pm.date).toLocaleDateString(locale) + (pm.date.includes('T') ? ' ' + new Date(pm.date).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : '') : '—';
      const typeLabel = 
        pm.type === 'Income' ? t('patients.excel.payIncome') :
        pm.type === 'Expense' ? t('patients.excel.payExpense') :
        pm.type === 'Refund' ? t('patients.excel.payRefund') :
        pm.type === 'Discount' ? t('patients.excel.payDiscount') : (pm.type || t('patients.excel.payFallback'));
      const methodLabel = formatPatientPayMethod(pm.method || pm.payment_method, language);
      const docName = doctors.find(d => d.id === pm.doctor_id)?.name || pm.doctor_name || t('patients.excel.cashier');
      const note = pm.categoryClean || pm.category || pm.notes || '—';

      lines.push(`"${idx + 1}","${sanitize(dateStr)}","${sanitize(typeLabel)}","${sanitize(methodLabel)}",${Number(pm.amount) || 0},"${sanitize(note)}","${sanitize(docName)}"`);
    });
  }

  // 7. Appointments
  addSection(t('patients.excel.sectionAppointments'));
  lines.push(`"${t('patients.excel.colNo')}","${t('patients.excel.colDate')}","${t('patients.excel.colTime')}","${t('patients.excel.colService')}","${t('patients.excel.colDoctor')}","${t('patients.excel.colPlanStatus')}"`);
  
  if (appointments.length === 0) {
    lines.push(`"—","${t('patients.excel.noAppointments')}","—","—","—","—"`);
  } else {
    appointments.forEach((ap, idx) => {
      const dateStr = ap.date ? new Date(ap.date).toLocaleDateString(locale) : (ap.appointment_date || '—');
      const timeStr = ap.time || ap.start_time || '09:00';
      const serviceStr = ap.service_name || ap.service || ap.title || t('patients.excel.appointmentFallback');
      const docName = doctors.find(d => d.id === ap.doctor_id || d.id === ap.doctor)?.name || ap.doctor || t('patients.excel.doctorFallback');
      const statusLabel = appointmentStatusLabel(ap.status, language);

      lines.push(`"${idx + 1}","${sanitize(dateStr)}","${sanitize(timeStr)}","${sanitize(serviceStr)}","${sanitize(docName)}","${sanitize(statusLabel)}"`);
    });
  }

  // 8. Form 043/u
  addSection(t('patients.excel.sectionChart'));
  lines.push(`"${t('patients.excel.colNo')}","${t('patients.excel.colDate')}","${t('patients.excel.colDoctor')}","${t('patients.excel.colLog')}"`);
  
  const logs = card043Data?.historyLogs || [];
  if (logs.length === 0) {
    lines.push(`"—","${t('patients.excel.noLogs')}","—","—"`);
  } else {
    logs.forEach((log, idx) => {
      lines.push(`"${idx + 1}","${sanitize(log.date || '—')}","${sanitize(log.doctor || t('patients.excel.doctorFallback'))}","${sanitize(log.content || '—')}"`);
    });
  }

  // Final Output Generation with UTF-8 BOM
  const csvContent = "\uFEFF" + lines.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const cleanName = (patient.full_name || t('patients.excel.patientFallback')).replace(/[^a-zA-Z0-9_\u0400-\u04FF]/g, '_');
  const dateStamp = tashkentToday();
  
  link.setAttribute("href", url);
  link.setAttribute("download", `${t('patients.excel.filePrefix')}_${cleanName}_Excel_${dateStamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
