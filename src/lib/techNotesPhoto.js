/** Drop a patient portrait that was packed into notes. The photo_url column keeps it. */

export function stripPackedPhoto(notes) {
  if (typeof notes !== 'string' || !notes.startsWith('[TECH_DATA]')) return notes;
  const endIdx = notes.indexOf('[END_TECH]');
  if (endIdx === -1) return notes;
  try {
    const existing = JSON.parse(notes.substring(11, endIdx));
    if (!existing || typeof existing !== 'object' || !Object.prototype.hasOwnProperty.call(existing, 'photo_url')) {
      return notes;
    }
    delete existing.photo_url;
    const rest = notes.substring(endIdx + 10).replace(/^\n/, '');
    return `[TECH_DATA]${JSON.stringify(existing)}[END_TECH]${rest ? `\n${rest}` : ''}`;
  } catch {
    return notes;
  }
}
