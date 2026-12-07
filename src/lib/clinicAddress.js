/** Show a street address. A value that only repeats the clinic name is not the address. Stored data is left as-is. */

export function addressesMatchName(address, name) {
  const street = String(address || '').trim().toLowerCase();
  const clinic = String(name || '').trim().toLowerCase();
  return Boolean(street && clinic && street === clinic);
}

export function visibleClinicAddress(clinic) {
  const name = clinic?.name || '';
  const column = String(clinic?.street_address || clinic?.location || '').trim();
  if (column && !addressesMatchName(column, name)) return column;
  const packed = String(clinic?.address || '').trim();
  if (!packed || addressesMatchName(packed, name)) return '';
  return packed;
}

/**
 * Decode helper: a real address column wins when the packed extra only repeats the clinic name.
 * Returns the address that should be kept on the object. Does not write to the database.
 */
export function preferClinicAddress(columnAddress, packedAddress, name) {
  const column = String(columnAddress || '').trim();
  const packed = String(packedAddress || '').trim();
  if (column && !addressesMatchName(column, name)) {
    if (!packed || addressesMatchName(packed, name)) return column;
  }
  return packed || column;
}
