/**
 * Payments, appointments, and expenses have a real `date` column and a
 * (clinic_id, date) index. Ordering those lists by created_date forces a sort
 * on the import clock and ignores that index.
 */
const DATE_TABLES = new Set(['Payment', 'Appointment', 'Expense']);

export function sqlOrderColumn(entityName, requested) {
  const raw = String(requested || '').replace(/^-/, '');
  if (DATE_TABLES.has(entityName) && raw === 'date') return 'date';
  return '';
}
