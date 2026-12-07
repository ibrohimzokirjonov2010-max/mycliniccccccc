/** Shared lists must not show the empty copy while the first fetch is still running. */
export function listSurface({ loading = false, count = 0 } = {}) {
  if (loading) return 'loading';
  if (!count) return 'empty';
  return 'ready';
}
