/** The allergy line the user typed. Display must not rewrite it. */
export function savedAllergyText(patient) {
  return String(patient?.important_info || '').trim();
}
