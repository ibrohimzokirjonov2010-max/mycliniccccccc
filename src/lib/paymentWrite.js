/**
 * Live `payments` columns. `appointment_id` is not among them: PostgREST
 * rejects that key with PGRST204 and the appointment dialog stays open.
 */
export const PAYMENT_WRITE_COLUMNS = [
  'id', 'clinic_id', 'branch_id', 'patient_id', 'patient_name', 'doctor_id',
  'doctor_name', 'commission_rate', 'doctor_commission', 'amount', 'date',
  'payment_method', 'method', 'type', 'category', 'description', 'notes',
  'form_data', 'paid_services', 'total_price', 'paid_amount', 'debt_amount',
  'discount', 'service_name', 'created_date', 'created_at', 'updated_date',
  'receipt_url',
];

const PAYMENT_WRITE_SET = new Set(PAYMENT_WRITE_COLUMNS);

/** Drop keys the payments table does not have, including appointment_id. */
export function sanitizePaymentWrite(payload) {
  const next = {};
  Object.entries(payload || {}).forEach(([key, value]) => {
    if (PAYMENT_WRITE_SET.has(key)) next[key] = value;
  });
  return next;
}

export function paymentWriteHasAppointmentId(payload) {
  return Object.prototype.hasOwnProperty.call(payload || {}, 'appointment_id');
}
