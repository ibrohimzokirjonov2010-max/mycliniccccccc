export function roleSessionKey(user) {
  return `${user?.id || ''}|${String(user?.role || '').toLowerCase()}`;
}

/** Role-scoped list filters must not survive a login or role change. */
export function shouldResetRoleFilters(previousKey, nextKey) {
  if (!nextKey || nextKey === '|') return false;
  if (!previousKey) return false;
  return previousKey !== nextKey;
}
