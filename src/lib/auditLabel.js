const ACTION = { insert: "qo'shildi", update: 'yangilandi', delete: "o'chirildi" };
const ENTITY = {
  payments: "To'lov",
  patients: 'Bemor',
  appointments: 'Uchrashuv',
  treatment_plans: 'Reja',
  expenses: 'Xarajat',
  services: 'Xizmat',
  users: 'Xodim',
  inventory: 'Ombor',
};

export function auditActionLabel(row) {
  const entity = ENTITY[row?.entity] || row?.entity || 'Yozuv';
  const action = ACTION[String(row?.action || '').toLowerCase()] || row?.action || '';
  return `${entity} ${action}`.trim();
}
