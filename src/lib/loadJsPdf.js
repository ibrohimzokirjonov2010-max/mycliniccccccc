/** jsPDF stays out of the patient-card chunk until a PDF is actually exported. */
export async function createJsPdf(options) {
  const mod = await import('jspdf');
  const JsPDF = mod.jsPDF || mod.default;
  return new JsPDF(options);
}
