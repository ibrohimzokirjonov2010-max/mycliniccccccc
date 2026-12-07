/** Statistics-only filter. Rows are not deleted or rewritten. */

export function isTestName(value) {
  return /^test\b/i.test(String(value || '').trim());
}

export function isTestRecord(row) {
  if (!row || typeof row !== 'object') return false;
  if (row.is_test === true) return true;
  return [row.name, row.full_name, row.patient_name, row.title, row.description, row.custom_category]
    .some((value) => isTestName(value));
}

export function excludeTestRecords(rows) {
  return (rows || []).filter((row) => !isTestRecord(row));
}
