/** Deep-merge translation fragments. Later values replace earlier ones. */
export function mergeDict(target, source) {
  const out = target && typeof target === 'object' && !Array.isArray(target) ? { ...target } : {};
  for (const [key, value] of Object.entries(source || {})) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      out[key] = mergeDict(out[key], value);
    } else {
      out[key] = value;
    }
  }
  return out;
}
