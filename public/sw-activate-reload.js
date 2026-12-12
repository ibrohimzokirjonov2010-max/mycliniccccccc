/* After a deploy, the previous service worker keeps serving its precached
   index.html (cache-first navigation). Claiming clients and navigating them
   once per build token loads the new shell. The token comes from
   /sw-build-token.js, emitted with a new value on every production build.
   A constant token skipped this navigation on every deploy after the first,
   including the #106 image-cache bump.
   This worker does not route supabase.co. Patient inserts are CORS POSTs;
   navigateFallback only handles mode "navigate", and no runtime route matches
   that host. Keep the flag URL in sync with swReloadFlag() in src/lib/swRoutes.js.
   Later deploys still refresh via the page controllerchange listener. */
const SW_RELOAD_TOKEN = typeof self.SW_RELOAD_TOKEN === 'string' ? self.SW_RELOAD_TOKEN.trim() : '';

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.clients.claim();
    if (!SW_RELOAD_TOKEN) return;
    const flagUrl = `https://sw-reload.local/${encodeURIComponent(SW_RELOAD_TOKEN)}`;
    const cache = await caches.open('sw-reload-guard');
    if (await cache.match(flagUrl)) return;
    await cache.put(flagUrl, new Response(SW_RELOAD_TOKEN));
    const windows = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });
    // Navigate after activate finishes. Awaiting client.navigate inside
    // waitUntil can deadlock: the navigation waits for activate, and
    // activate would wait for the navigation.
    setTimeout(() => {
      windows.forEach((client) => {
        const url = client.url || '';
        if (!url.startsWith('http') || typeof client.navigate !== 'function') return;
        client.navigate(url).catch(() => {});
      });
    }, 50);
  })());
});
