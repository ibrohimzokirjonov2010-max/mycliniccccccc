/** Drop the previous user's session, caches, and browser storage. */

const KEEP = new Set([
  'has_completed_onboarding',
  'i18nextLng',
  'language',
  'app_language',
  'theme',
]);

export function storageKeysToDrop(keys) {
  return (keys || []).filter((key) => {
    if (!key || KEEP.has(key)) return false;
    return true;
  });
}

export function clearBrowserStorage(storage) {
  if (!storage) return [];
  const keys = [];
  for (let i = 0; i < storage.length; i += 1) keys.push(storage.key(i));
  const drop = storageKeysToDrop(keys);
  drop.forEach((key) => storage.removeItem(key));
  return drop;
}
