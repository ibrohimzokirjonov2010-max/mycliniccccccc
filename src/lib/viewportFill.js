/**
 * Keep the app canvas as tall as the visible iPhone screen.
 * iOS Safari/PWA can report a short 100dvh while the visual viewport is taller
 * (toolbar collapse, Home Screen standalone). A short canvas leaves a blank band.
 */
export function measureViewportFill(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return 0;
  const vv = win.visualViewport;
  const visual = vv ? vv.height + (vv.offsetTop || 0) : 0;
  return Math.ceil(Math.max(
    win.innerHeight || 0,
    visual,
    win.document?.documentElement?.clientHeight || 0,
  ));
}

export function applyViewportFill(win = typeof window !== 'undefined' ? window : null) {
  if (!win?.document?.documentElement) return 0;
  const height = measureViewportFill(win);
  if (height > 0) {
    win.document.documentElement.style.setProperty('--app-vvh', `${height}px`);
  }
  return height;
}

export function installViewportFill(win = typeof window !== 'undefined' ? window : null) {
  if (!win?.document) return () => {};
  const apply = () => { applyViewportFill(win); };
  apply();
  win.addEventListener('resize', apply, { passive: true });
  win.addEventListener('orientationchange', apply, { passive: true });
  win.visualViewport?.addEventListener('resize', apply, { passive: true });
  win.visualViewport?.addEventListener('scroll', apply, { passive: true });
  return () => {
    win.removeEventListener('resize', apply);
    win.removeEventListener('orientationchange', apply);
    win.visualViewport?.removeEventListener('resize', apply);
    win.visualViewport?.removeEventListener('scroll', apply);
  };
}
