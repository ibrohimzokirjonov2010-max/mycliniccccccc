/** tooth_records has no doctor column. Keep the name in notes so the chart still shows who treated the tooth. */

export function prepareToothRecordWrite(record) {
  const next = { ...(record || {}) };
  const doctor = String(next.doctor || next.doctor_name || '').trim();
  delete next.doctor;
  delete next.doctor_name;
  if (!doctor) return next;
  const note = `Shifokor: ${doctor}`;
  const notes = String(next.notes || '');
  if (!notes.includes(note)) next.notes = notes ? `${notes} ${note}` : note;
  return next;
}
