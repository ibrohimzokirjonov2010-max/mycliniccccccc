import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chunkReloadClaimed,
  claimChunkReload,
  isChunkLoadError,
} from './chunkReload.js';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

test('isChunkLoadError matches Chrome, Firefox, and Safari chunk messages', () => {
  assert.equal(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module')), true);
  assert.equal(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://preview.example/assets/Inventory-abc.js')), true);
  assert.equal(isChunkLoadError(new TypeError('error loading dynamically imported module')), true);
  assert.equal(isChunkLoadError(new TypeError('error loading dynamically imported module: https://preview.example/assets/Services-abc.js')), true);
  assert.equal(isChunkLoadError(new TypeError('Importing a module script failed')), true);
  assert.equal(isChunkLoadError(new TypeError('Importing a module script failed.')), true);
  assert.equal(isChunkLoadError({ name: 'ChunkLoadError', message: 'Loading chunk 7 failed' }), true);
  assert.equal(isChunkLoadError({ message: 'Saqlashda xatolik', name: 'Error' }), false);
  assert.equal(isChunkLoadError(null), false);
});

test('a build reloads once, and the next build can reload again', () => {
  const storage = memoryStorage();
  assert.equal(claimChunkReload(storage, 'build-a'), true);
  assert.equal(chunkReloadClaimed(storage, 'build-a'), true);
  assert.equal(claimChunkReload(storage, 'build-a'), false);
  assert.equal(claimChunkReload(storage, 'build-a'), false);
  assert.equal(claimChunkReload(storage, 'build-b'), true);
  assert.equal(claimChunkReload(storage, 'build-b'), false);
  assert.equal(claimChunkReload(null, 'build-a'), false);
});
