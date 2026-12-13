/**
 * Workbox runtime routes for the clinic PWA.
 * RegExp patterns are tested against the full request URL (url.href),
 * which is what Workbox RegExpRoute does. A patient insert is a CORS POST
 * to Supabase and matches none of these. navigateFallback only applies to
 * navigation requests (mode === "navigate"), never to that POST.
 */
export const SUPABASE_PATIENTS_URL = 'https://zvyggjldzkxwufpnaatr.supabase.co/rest/v1/patients';

export const runtimeCachingPatterns = {
  api: /^\/api\//,
  assets: /\/assets\/.*\.(?:js|css)$/,
  teethPng: ({ url }) => url.pathname.startsWith('/teeth/') && /\.png$/i.test(url.pathname),
  images: ({ url }) => !url.pathname.startsWith('/teeth/') && /\.(?:png|jpg|jpeg|svg|webp|gif)$/i.test(url.pathname),
  googleFonts: /^https:\/\/fonts\.googleapis\.com/,
};

const ROUTES = [
  ['api-cache', runtimeCachingPatterns.api],
  ['assets-cache', runtimeCachingPatterns.assets],
  ['teeth-png', runtimeCachingPatterns.teethPng],
  ['images', runtimeCachingPatterns.images],
  ['google-fonts', runtimeCachingPatterns.googleFonts],
];

export function matchRuntimeRoute(requestUrl) {
  const url = new URL(requestUrl);
  for (const [name, pattern] of ROUTES) {
    const hit = pattern instanceof RegExp ? pattern.test(url.href) : pattern({ url });
    if (hit) return name;
  }
  return null;
}

/** Workbox navigateFallback is a NavigationRoute: document navigations only. */
export function navigationFallbackApplies(mode) {
  return mode === 'navigate';
}

/** One guard URL per deployed service worker. An empty token stores nothing. The page, not this flag, decides when to reload. */
export function swReloadFlag(token) {
  const safe = String(token || '').trim();
  if (!safe) return null;
  return `https://sw-reload.local/${encodeURIComponent(safe)}`;
}
