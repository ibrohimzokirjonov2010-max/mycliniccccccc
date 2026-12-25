import { translate } from './appTranslate.js';

function serviceRows(services) {
  return (Array.isArray(services) ? services : []).filter((row) => {
    if (!row || typeof row !== 'object') return false;
    if (Array.isArray(row.items)) return row.items.some((item) => item && (item.service_name || item.name));
    return Boolean(row.service_name || row.name || row.service_id);
  });
}

/** Block a saved plan that has no services or a zero total. Does not rewrite stored rows. */
export function planDraftError(services, totalPrice) {
  if (!serviceRows(services).length) return translate('remaining.lib.planNeedService');
  if (!(Number(totalPrice) > 0)) return translate('remaining.lib.planPriceZero');
  return '';
}

/** Collapse repeated spaces while typing. Does not invent a category for an empty field. */
export function normalizeCategoryInput(value) {
  return String(value ?? '').replace(/[ \t]{2,}/g, ' ').replace(/^\s+/, '');
}

export function normalizeCategoryName(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}
