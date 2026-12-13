const CHUNK_ERROR_RE =
  /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk [\d]+ failed|ChunkLoadError|error loading dynamically imported module|Unable to preload CSS|Failed to load module script|Load failed|dynamically imported module/i;

function errorText(error) {
  if (!error) return '';
  if (typeof error === 'string') return error;
  return [error.message, error.cause?.message].filter(Boolean).join('\n');
}

/** Chrome, Firefox, and Safari each phrase a stale dynamic import differently. */
export function isChunkLoadError(error) {
  if (!error) return false;
  if (error?.name === 'ChunkLoadError' || error?.cause?.name === 'ChunkLoadError') return true;
  const msg = errorText(error);
  if (CHUNK_ERROR_RE.test(msg)) return true;
  if (error instanceof TypeError && /fetch|load|module|import/i.test(msg)) return true;
  return false;
}

export function chunkReloadStorageKey(buildId) {
  const id = String(buildId || '').trim() || 'dev';
  return `chunk_reload:${id}`;
}

export function chunkReloadClaimed(storage, buildId) {
  if (!storage) return false;
  try {
    return storage.getItem(chunkReloadStorageKey(buildId)) === '1';
  } catch {
    return false;
  }
}

/**
 * One automatic reload per build. A later deploy has a new id, so the same
 * tab can reload again. A second failure of this build returns false and the
 * error page may show.
 */
export function claimChunkReload(storage, buildId) {
  if (!storage) return false;
  const key = chunkReloadStorageKey(buildId);
  try {
    if (storage.getItem(key) === '1') return false;
    storage.setItem(key, '1');
    return true;
  } catch {
    return false;
  }
}

export function currentBuildToken() {
  try {
    return import.meta.env.VITE_BUILD_ID || 'dev';
  } catch {
    return 'dev';
  }
}

export function installPreloadErrorReload() {
  if (typeof window === 'undefined' || window.__crmChunkPreloadReload) return;
  window.__crmChunkPreloadReload = true;
  window.addEventListener('vite:preloadError', (event) => {
    const payload = event?.payload;
    if (payload && !isChunkLoadError(payload)) return;
    if (!claimChunkReload(window.sessionStorage, currentBuildToken())) return;
    event.preventDefault?.();
    window.location.reload();
  });
}
