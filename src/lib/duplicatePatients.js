import { canonicalPhone, phoneKey } from './phoneNumber.js';

function nameKey(row) {
  return String(row?.full_name || row?.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** One card per person. Same id, or the same name and phone, is listed once. */
export function uniquePatientMatches(rows) {
  const seen = new Set();
  const unique = [];
  for (const row of rows || []) {
    if (!row) continue;
    const id = String(row.id || '');
    const person = `${nameKey(row)}|${phoneKey(row.phone || row.phone_secondary || '')}`;
    const key = id || person;
    if (!key || key === '|' || seen.has(id) || seen.has(person)) continue;
    if (id) seen.add(id);
    if (person !== '|') seen.add(person);
    unique.push(row);
  }
  return unique;
}

export function duplicatePatientLabel(rows) {
  return uniquePatientMatches(rows)
    .map((row) => {
      const name = String(row.full_name || row.name || '').trim();
      const phone = row.phone ? canonicalPhone(row.phone) : '';
      if (name && phone) return `${name} (${phone})`;
      return name || phone || 'mavjud kartochka';
    })
    .filter(Boolean)
    .slice(0, 4)
    .join(', ');
}

export function duplicateMatchKey(rows) {
  return uniquePatientMatches(rows).map((row) => String(row.id || nameKey(row))).sort().join('|');
}
