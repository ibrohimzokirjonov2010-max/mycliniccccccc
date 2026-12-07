/** tooth_records.doctor is the chart name. doctor_name is the same value. */

export function prepareToothRecordWrite(record) {
  const next = { ...(record || {}) };
  const doctor = String(next.doctor || next.doctor_name || '').trim();
  delete next.doctor_name;
  if (doctor) next.doctor = doctor;
  else delete next.doctor;
  return next;
}
