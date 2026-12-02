/** Name on a payment row. A real patient_id is not "unknown". */

export function paymentPatientLabel(payment, patients) {
  const named = String(payment?.patient_name || '').trim();
  if (named) return named;
  const id = payment?.patient_id == null ? '' : String(payment.patient_id);
  if (!id) return '';
  const row = (patients || []).find((item) => item && String(item.id) === id);
  return String(row?.full_name || row?.name || '').trim();
}

export function isAdvancePayment(payment) {
  if (payment?.advance === true) return true;
  return /\[\[advance\]\]/.test(String(payment?.notes || ''));
}
