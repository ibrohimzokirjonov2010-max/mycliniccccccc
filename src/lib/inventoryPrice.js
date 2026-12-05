/** Inventory money lives in `inventory.price`. The screens still say `price_per_unit`. */

import { readMoney } from './implantRecord.js';

export function canonicalInventoryPrice(record) {
  const unit = readMoney(record?.price_per_unit);
  if (unit != null) return unit;
  return readMoney(record?.price);
}

export function prepareInventoryWrite(record) {
  const next = { ...(record || {}) };
  const price = canonicalInventoryPrice(next);
  if (price != null) next.price = price;
  delete next.price_per_unit;
  return next;
}

export function normalizeInventoryRead(record) {
  if (!record || typeof record !== 'object') return record;
  const price = readMoney(record.price) ?? readMoney(record.price_per_unit);
  if (price == null) return { ...record, price_per_unit: record.price_per_unit ?? null };
  return { ...record, price, price_per_unit: price };
}

export const INVENTORY_COLUMNS_NEVER_DROP = ['price', 'price_per_unit'];
