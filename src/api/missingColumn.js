import { translate } from '../lib/appTranslate.js';

/** Parse PostgREST / Postgres "column does not exist" errors. */

const COLUMN_PATTERNS = [
  /the '([A-Za-z_][A-Za-z0-9_]*)' column/,
  /column "([A-Za-z_][A-Za-z0-9_]*)"/,
  /column '([A-Za-z_][A-Za-z0-9_]*)'/,
  /field "([A-Za-z_][A-Za-z0-9_]*)"/,
  /column (?:[\w"]+\.)+([A-Za-z_][A-Za-z0-9_]*) does not exist/i,
];

export function missingColumnFromError(error) {
  const message = String(error?.message || error || '');
  if (!message) return null;
  const code = String(error?.code || '');
  const looksMissing = code === '42703'
    || code === 'PGRST204'
    || code === 'PGRST200'
    || /column|does not exist|schema cache/i.test(message);
  if (!looksMissing) return null;
  for (const pattern of COLUMN_PATTERNS) {
    const match = message.match(pattern);
    if (match) return match[1];
  }
  return null;
}

/**
 * Columns that must not be stripped after PGRST204.
 * Dropping them saved the row and lost the value (implant price, stock price).
 */
const NEVER_DROP = {
  Implant: new Set([
    'price',
    'narxi',
    'service_name',
    'service_custom',
    'services_list',
    'tooth_data_map',
    'incomplete_data',
    'needs_fill',
  ]),
  Inventory: new Set(['price', 'price_per_unit']),
};

export function missingColumnMustSurface(entityName, column) {
  const guarded = NEVER_DROP[entityName];
  return !!column && !!guarded && guarded.has(column);
}

export function surfacedMissingColumnError(entityName, column) {
  const label = entityName === 'Inventory' ? translate('remaining.api.inventoryLabel') : translate('remaining.api.implantLabel');
  const error = new Error(
    translate('remaining.api.surfacedMissingColumn', { label, column }),
  );
  error.code = 'PGRST204';
  error.column = column;
  return error;
}

/**
 * Shorter select list after PostgREST reports one named column is missing.
 * null when the error is not that case, so the caller can stop retrying.
 */
export function selectWithoutMissingColumn(columns, error) {
  const missing = missingColumnFromError(error);
  if (!missing || !Array.isArray(columns) || !columns.includes(missing)) return null;
  return columns.filter((name) => name !== missing);
}

/**
 * Clinic insert/update retries must drop the missing name from the row and
 * from the returning select. Stripping only the body leaves `.select('...,address')`
 * and the next attempt is still 42703.
 */
export function dropMissingWriteColumn(record, columns, error) {
  const missing = missingColumnFromError(error);
  if (!missing) return null;
  const inRecord = !!record && Object.prototype.hasOwnProperty.call(record, missing);
  const nextColumns = selectWithoutMissingColumn(columns, error);
  if (!inRecord && !nextColumns) return null;
  const nextRecord = { ...(record || {}) };
  if (inRecord) delete nextRecord[missing];
  return {
    record: nextRecord,
    columns: nextColumns || [...(columns || [])],
    column: missing,
  };
}

/** Drop a missing column. Swap created_date ↔ created_at so either schema still stamps the row. */
export function omitMissingColumn(record, column) {
  const next = { ...(record || {}) };
  if (column === 'created_date' && next.created_at == null && next.created_date != null) {
    next.created_at = next.created_date;
  }
  if (column === 'created_at' && next.created_date == null && next.created_at != null) {
    next.created_date = next.created_at;
  }
  delete next[column];
  return next;
}
