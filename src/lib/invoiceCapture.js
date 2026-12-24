/**
 * Rasterise a hisob-faktura node without clipping text or dropping the logo.
 * html2canvas is loaded from the existing CDN fallback used by the wizard.
 */

async function ensureHtml2Canvas() {
  if (typeof window === 'undefined') throw new Error('html2canvas needs a browser');
  if (window.html2canvas) return window.html2canvas;
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
  if (!window.html2canvas) throw new Error('html2canvas failed to load');
  return window.html2canvas;
}

function waitForImages(root) {
  const images = [...(root?.querySelectorAll?.('img') || [])];
  if (images.length === 0) return Promise.resolve();
  return Promise.all(images.map((img) => {
    if (img.complete && img.naturalWidth > 0) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => resolve();
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    });
  }));
}

function unlockClone(cloned) {
  if (!cloned || !cloned.style) return;
  cloned.style.overflow = 'visible';
  cloned.style.maxHeight = 'none';
  cloned.style.height = 'auto';
  cloned.style.transform = 'none';
  cloned.querySelectorAll('*').forEach((node) => {
    if (!node.style) return;
    const overflow = node.style.overflow || '';
    if (overflow === 'hidden' || overflow === 'clip') node.style.overflow = 'visible';
  });
}

/**
 * Capture `#new-patient-receipt` (or any invoice node) at its natural width.
 * Does not squeeze the paper to 420px — that crop was clipping descenders.
 */
export async function captureInvoicePng(element) {
  if (!element) throw new Error('Invoice element missing');
  const html2canvas = await ensureHtml2Canvas();
  await waitForImages(element);
  if (document.fonts?.ready) {
    try { await document.fonts.ready; } catch { /* ignore */ }
  }

  const sheet = element.closest('.new-patient-receipt-sheet');
  const prev = {
    width: element.style.width,
    overflow: element.style.overflow,
    transform: element.style.transform,
    sheetOverflow: sheet?.style.overflow,
    sheetMaxHeight: sheet?.style.maxHeight,
  };

  const captureWidth = Math.max(element.scrollWidth || 0, element.offsetWidth || 0, 320);
  element.style.width = `${captureWidth}px`;
  element.style.overflow = 'visible';
  element.style.transform = 'none';
  if (sheet) {
    sheet.style.overflow = 'visible';
    sheet.style.maxHeight = 'none';
  }

  try {
    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      scrollX: 0,
      scrollY: 0,
      windowWidth: Math.max(captureWidth, document.documentElement.clientWidth || captureWidth),
      onclone: (_doc, cloned) => unlockClone(cloned),
    });
    return canvas.toDataURL('image/png', 1.0);
  } finally {
    element.style.width = prev.width;
    element.style.overflow = prev.overflow;
    element.style.transform = prev.transform;
    if (sheet) {
      sheet.style.overflow = prev.sheetOverflow;
      sheet.style.maxHeight = prev.sheetMaxHeight;
    }
  }
}
