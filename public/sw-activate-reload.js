/* After a deploy, the previous service worker keeps serving its precached
   index.html until the page reloads. This worker claims clients and drops
   stale reload-guard cache entries for older build tokens. It does not
   navigate open windows: that raced the page controllerchange listener and
   reloaded every tab twice, including ones with a dialog open.
   The page (src/lib/swUpdate.js) is the only reload. It waits until no
   dialog is open and no form is dirty.
   The token comes from /sw-build-token.js, a new value on every production
   build. Do not replace it with one constant string.
   This worker does not route supabase.co. Patient inserts are CORS POSTs;
   navigateFallback only handles mode "navigate". Keep the flag URL in sync
   with swReloadFlag() in src/lib/swRoutes.js. */
const SW_RELOAD_TOKEN = typeof self.SW_RELOAD_TOKEN === 'string' ? self.SW_RELOAD_TOKEN.trim() : '';

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.clients.claim();
    if (!SW_RELOAD_TOKEN) return;
    const flagUrl = `https://sw-reload.local/${encodeURIComponent(SW_RELOAD_TOKEN)}`;
    const cache = await caches.open('sw-reload-guard');
    const keys = await cache.keys();
    await Promise.all(keys.map((request) => (
      request.url === flagUrl ? Promise.resolve(false) : cache.delete(request)
    )));
    await cache.put(flagUrl, new Response(SW_RELOAD_TOKEN));
  })());
});
