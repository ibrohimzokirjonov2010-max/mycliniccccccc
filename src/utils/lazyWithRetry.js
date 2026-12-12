import { lazy } from 'react';
import {
  claimChunkReload,
  chunkReloadClaimed,
  currentBuildToken,
  installPreloadErrorReload,
  isChunkLoadError,
} from '@/lib/chunkReload';

export { installPreloadErrorReload, isChunkLoadError };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function importWithRetries(factory, retries = 2) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await factory();
    } catch (error) {
      lastError = error;
      if (!isChunkLoadError(error) || attempt === retries) break;
      await sleep(350 * (attempt + 1));
    }
  }
  throw lastError;
}

function browserStorage() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function holdForReload() {
  return new Promise(() => {});
}

/**
 * One soft reload per build when a stale chunk 404s. The session flag is
 * `chunk_reload:<build id>`, not a permanent "1", so the next deploy can
 * reload once. A second failure of the same build throws and the page
 * error boundary may show.
 */
export function lazyWithRetry(factory) {
  return lazy(async () => {
    const token = currentBuildToken();
    try {
      const mod = await importWithRetries(factory);
      if (mod?.default || mod?.__esModule) return mod;
      if (chunkReloadClaimed(browserStorage(), token)) return holdForReload();
      throw new Error('Failed to fetch dynamically imported module');
    } catch (error) {
      if (typeof window !== 'undefined' && isChunkLoadError(error) && claimChunkReload(browserStorage(), token)) {
        window.location.reload();
        return holdForReload();
      }
      throw error;
    }
  });
}

export default lazyWithRetry;
