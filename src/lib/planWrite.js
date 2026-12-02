import { base44 } from '@/api/base44Client';
import { findOpenPlanForTeeth, mergePlanLines } from '@/lib/planIdempotency';
import { syncPatientBalance } from '@/lib/treatmentDelete';

const LOCKED = 'patient-y2ii8ynf2';

/**
 * One open plan per tooth. A second save for the same tooth updates that plan.
 */
export async function saveToothPlanLines({ patient, doctor, lines, total, completed = false }) {
  if (!patient?.id || patient.id === LOCKED) return null;
  const rows = (lines || []).map((row) => ({
    ...row,
    tooth: row.tooth || row.tooth_number,
    status: row.status || (completed ? 'completed' : 'planned'),
    ...(completed ? { completed: true } : {}),
  }));
  const teeth = [];
  rows.forEach((row) => {
    const label = String(row.tooth_number || '').trim();
    if (label && !teeth.includes(label)) teeth.push(label);
  });
  const names = [...new Set(rows.map((row) => String(row.service_name || '').trim()).filter(Boolean))];
  const shown = names.slice(0, 2).join(', ') + (names.length > 2 ? ` +${names.length - 2} ta` : '');
  const planName = [shown || 'Davolash rejasi', teeth.length ? `· ${teeth.join(', ')}` : ''].filter(Boolean).join(' ');
  const existingRows = await base44.entities.TreatmentPlan.filter({ patient_id: patient.id }, '-created_date', 50);
  const open = findOpenPlanForTeeth(existingRows, patient.id, teeth);
  if (open) {
    const merged = mergePlanLines(open.services, rows);
    if (merged.added === 0) return { plan: open, duplicate: true };
    const nextTotal = merged.services.reduce((sum, row) => sum + (Number(row.price) || 0), 0);
    const plan = await base44.entities.TreatmentPlan.update(open.id, {
      services: merged.services,
      total_price: nextTotal,
      tooth_number: [...new Set([...teeth, ...String(open.tooth_number || '').split(/[^0-9]+/).filter(Boolean)])].join(', '),
    });
    await syncPatientBalance(patient.id);
    return { plan: plan || open, duplicate: false, updated: true };
  }
  const planTotal = Number(total) || rows.reduce((sum, row) => sum + (Number(row.price) || 0), 0);
  const plan = await base44.entities.TreatmentPlan.create({
    name: planName,
    patient_id: patient.id,
    patient_name: patient.full_name || '',
    doctor_id: doctor?.doctor_id || doctor?.id || '',
    doctor_name: doctor?.doctor_name || doctor?.name || '',
    status: completed ? 'completed' : 'planned',
    priority: 'medium',
    tooth_number: teeth.join(', '),
    services: rows,
    total_price: planTotal,
    discount_percent: 0,
    discount_amount: 0,
    notes: `Davolash rejasi: ${teeth.join(', ')}`,
    installment_plan: null,
  });
  if (planTotal > 0 && plan?.id) {
    await base44.entities.Payment.create({
      patient_id: patient.id,
      patient_name: patient.full_name || '',
      doctor_id: doctor?.doctor_id || doctor?.id || '',
      type: 'Debt',
      category: `Reja: ${teeth.join(', ')}`,
      amount: planTotal,
      method: '—',
      date: new Date().toISOString().split('T')[0],
      notes: `Linked to Plan: ${plan.id}`,
    });
    await syncPatientBalance(patient.id);
  }
  return { plan, duplicate: false, updated: false, name: plan?.name || planName };
}
