/** Pure dictionary lookup. A missing key uses the string fallback instead of the raw key. */
export function lookupTranslation(dict, key, params, fallback) {
  const keys = String(key || '').split('.');
  let value = dict;
  for (const part of keys) {
    value = value?.[part];
    if (value === undefined) break;
  }
  if (params && typeof params === 'object' && params.returnObjects === true && value != null && typeof value === 'object') {
    return value;
  }
  const defaultVal = typeof params === 'string' ? params : fallback;
  let result;
  if (typeof value === 'string' || typeof value === 'number') {
    result = String(value);
  } else if (value !== null && typeof value === 'object') {
    result = defaultVal || key;
  } else {
    result = defaultVal !== undefined ? defaultVal : key;
  }
  if (params && typeof params === 'object' && typeof result === 'string') {
    Object.entries(params).forEach(([name, replacement]) => {
      result = result.replace(new RegExp(`\\{${name}\\}`, 'g'), String(replacement));
    });
  }
  return result;
}
