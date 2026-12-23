const PLAN_ID_RE = /\[\[plan_id:([^\]]+)\]\]/g;

/** Drop a leading [TECH_DATA] block so the edit form does not resubmit a stale status. */
export function stripAppointmentTechNotes(notes) {
  const raw = String(notes || '');
  if (!raw.startsWith('[TECH_DATA]')) return raw;
  const end = raw.indexOf('[END_TECH]');
  if (end < 0) return raw;
  return raw.substring(end + '[END_TECH]'.length).replace(/^\n/, '');
}

/** Hide the stored plan marker. Show the plan name when the list is known. */
export function appointmentNoteDisplay(notes, plans = []) {
  const raw = stripAppointmentTechNotes(notes);
  const ids = [...raw.matchAll(PLAN_ID_RE)].map((match) => String(match[1] || '').trim()).filter(Boolean);
  const cleaned = raw.replace(PLAN_ID_RE, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const names = [];
  ids.forEach((id) => {
    const plan = (plans || []).find((row) => String(row?.id) === id);
    const name = String(plan?.name || plan?.title || '').trim();
    if (name && !cleaned.includes(name) && !names.includes(name)) names.push(name);
  });
  return [cleaned, ...names].filter(Boolean).join('\n');
}
