/**
 * Copy text without throwing in restricted browsers or WebViews.
 * Tries the async clipboard API, then a hidden textarea + execCommand.
 */
export async function copyTextSafe(text, env = globalThis) {
  const value = String(text ?? '');
  const nav = env?.navigator;
  const doc = env?.document;

  try {
    if (typeof nav?.clipboard?.writeText === 'function') {
      await nav.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Permission, insecure context, or WebView denial: use the fallback.
  }

  if (!doc?.body || typeof doc.createElement !== 'function') return false;

  let area;
  try {
    area = doc.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.setAttribute('aria-hidden', 'true');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '-9999px';
    doc.body.appendChild(area);
    area.focus?.();
    area.select?.();
    area.setSelectionRange?.(0, value.length);
    return doc.execCommand?.('copy') === true;
  } catch {
    return false;
  } finally {
    try {
      if (area?.parentNode) area.parentNode.removeChild(area);
    } catch {
      // Ignore cleanup failures; the modal must still be able to close.
    }
  }
}
