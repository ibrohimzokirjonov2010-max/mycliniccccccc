/**
 * Columns a create/update may send. The CI check requires each name to exist
 * in scripts/schema-baseline.json or in supabase/migrations.
 * Fields that live only inside notes are listed in NOTE_ONLY_FIELDS and are
 * removed once, before the request. A missing real column is not retried.
 */
export const ENTITY_WRITE_COLUMNS = {
  Technician: [
    'id', 'clinic_id', 'branch_id', 'name', 'phone', 'specialization',
    'is_active', 'notes', 'created_date', 'updated_date',
  ],
  Recall: [
    'id', 'clinic_id', 'branch_id', 'patient_id', 'patient_name', 'patient_phone',
    'phone', 'doctor_id', 'type', 'type_label', 'status', 'recall_date',
    'recall_time', 'recall_rule', 'start_date', 'reason', 'treatment_type',
    'send_sms', 'send_telegram', 'telegram_chat_id', 'notes',
    'created_date', 'updated_date',
  ],
  Implant: [
    'id', 'clinic_id', 'branch_id', 'patient_id', 'patient_name', 'patient_phone',
    'tooth_number', 'tooth_id', 'tooth_numbers', 'implant_type', 'brand', 'brend',
    'model', 'size', 'diameter', 'length', 'firma', 'firma_custom', 'lot_number',
    'torque', 'isq', 'bone_type', 'doctor', 'doctor_id', 'lifecycle_status',
    'reminder_months', 'reminder_date', 'placement_date', 'placed_date', 'status',
    'notes', 'radiograph_url', 'passport_url', 'cost', 'price', 'tooth_data',
    'extra_services', 'extra_service_prices', 'factura', 'hizmat_turi',
    'xray_urls', 'timeline', 'complications', 'audit_log', 'step',
    'incomplete_data', 'needs_fill', 'service_name', 'service_custom',
    'services_list', 'tooth_data_map', 'created_date', 'updated_date',
  ],
  ToothRecord: [
    'id', 'clinic_id', 'patient_id', 'tooth_number', 'condition', 'treatment',
    'notes', 'image_url', 'doctor', 'created_date', 'updated_date',
  ],
};

/** Packed into notes on purpose. They are not table columns and are not retried. */
export const NOTE_ONLY_FIELDS = {
  User: [
    'workingHours', 'page_access', 'show_on_schedule', 'avatar_url', 'photo_url', 'photo', 'avatar',
    'image', 'salary_type', 'is_active', 'color', 'telegram_chat_id',
  ],
  Implant: ['narxi', 'stage_items', 'stage_media'],
  TechnicianJob: ['photo_urls'],
};

const WRITE_SETS = Object.fromEntries(
  Object.entries(ENTITY_WRITE_COLUMNS).map(([name, columns]) => [name, new Set(columns)]),
);

export function columnsFor(entityName) {
  return WRITE_SETS[entityName] || null;
}

/** Drop note-only names, then keep known columns when this entity has a list. */
export function pickWritableColumns(entityName, record) {
  const next = { ...(record || {}) };
  const packed = NOTE_ONLY_FIELDS[entityName];
  if (packed) packed.forEach((key) => { delete next[key]; });
  const allowed = columnsFor(entityName);
  if (!allowed) return next;
  const picked = {};
  Object.entries(next).forEach(([key, value]) => {
    if (allowed.has(key)) picked[key] = value;
  });
  return picked;
}
