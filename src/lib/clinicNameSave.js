/**
 * Clinic name fields are stored as typed. EvroDent is a display alias for old
 * product names and must not be written back unless the user edits the field.
 */

/** What the settings input shows: the stored string, including an old brand name. */
export function clinicNameInputValue(storedName) {
  if (storedName == null) return '';
  return String(storedName);
}

/**
 * Name sent on save.
 * An untouched field always sends the stored name, even if the input was
 * filled with the display alias.
 */
export function clinicNameSaveValue(storedName, inputValue, { touched = false } = {}) {
  if (!touched) return clinicNameInputValue(storedName);
  return String(inputValue ?? '');
}
