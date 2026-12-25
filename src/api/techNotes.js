/** Keep [TECH_DATA] keys that a partial update did not mention. */

function readTech(notes) {
  const text = String(notes || '');
  if (!text.startsWith('[TECH_DATA]')) return null;
  const endIdx = text.indexOf('[END_TECH]');
  if (endIdx < 0) return null;
  try {
    const parsed = JSON.parse(text.substring(11, endIdx));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return { data: parsed, rest: text.substring(endIdx + 10).replace(/^\n/, '') };
  } catch {
    return null;
  }
}

/** A failed or empty pre-read must not rewrite notes. */
export function techPreReadOk(record, error) {
  if (error) return false;
  if (!record || typeof record !== 'object') return false;
  return true;
}

/**
 * Reattach tech keys from the stored notes when the outgoing notes dropped them.
 * Known fields are still overwritten later by the encoder.
 */
export function preserveUnknownTechKeys(existingNotes, outgoingNotes) {
  const existing = readTech(existingNotes);
  if (!existing) return outgoingNotes == null ? '' : String(outgoingNotes);
  const outgoing = outgoingNotes == null ? '' : String(outgoingNotes);
  const current = readTech(outgoing);
  if (current) {
    const merged = { ...existing.data, ...current.data };
    return `[TECH_DATA]${JSON.stringify(merged)}[END_TECH]${current.rest ? `\n${current.rest}` : ''}`;
  }
  return `[TECH_DATA]${JSON.stringify(existing.data)}[END_TECH]${outgoing ? `\n${outgoing}` : ''}`;
}
