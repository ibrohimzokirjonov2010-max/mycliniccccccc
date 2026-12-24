/**
 * Hisob-faktura brand mark.
 * Custom clinic logos win; otherwise the official EvroDent D mark is used.
 * Inline SVG keeps html2canvas / print from dropping a remote or icon-font glyph.
 */

export const EVRODENT_MARK_SRC = '/brand/mark-navy.svg';

const MARK_PATH =
  'M627.97,559.2C632.49,563.06 640.42,565.24 646.36,567.1C659.54,571.22 672.33,573.23 686.13,570.89C702.59,568.11 716.86,559.11 733.85,565.03C754.16,572.12 754.5,594.28 753.07,611.87C751.04,636.99 733.18,675.79 722.87,699.35C719.28,707.57 713.63,715.8 711.48,724.33C719.55,720.21 734.41,698.55 740.03,690.16C760.36,659.77 777.98,624.46 780.94,587.63C782.51,568.17 777.91,544.82 758.65,535.2C728.35,520.04 695.4,542.28 666.85,551.72C654.13,555.92 640.82,556.6 627.97,559.2ZM609.81,725.11C608.34,717.39 599.43,704.37 596.02,696.1C582.03,662.09 536.78,573.88 588.65,552.13C598.76,547.89 609.41,550.49 619.87,550.68C633.61,550.94 653.35,550.73 665.99,545.88C659.81,541.89 651.1,540.11 644.15,536.76C634.97,532.33 626.66,525.9 617.15,522.16C609.1,519 601.27,516.52 592.63,515.82C569.19,513.93 545.34,530.67 536.91,552.1C533.66,560.36 532.62,569.13 532.07,577.87C531.68,584.17 533.12,590.97 534.28,597.14C540.88,632.36 561.05,662.93 580.97,691.91C586.3,699.66 602.49,721.48 609.81,725.11ZM469.34,382.97C463.18,390.42 458.48,399.33 452.97,407.34C442.09,423.18 431.66,439.37 420.97,455.34C416.94,461.37 400.76,483.78 399.22,488.62C403.45,490.44 471.18,489.19 481.88,489.19C554.95,489.19 627.79,488.19 700.88,488.19C714.29,488.19 727.69,487.94 741.12,487.94C766.37,487.94 785.34,488.72 807.09,503.28C830.99,519.27 839.07,550 839.07,577.12C839.07,630.37 812.81,689.42 768.09,720.16C725.67,749.32 686.01,746.82 637.37,746.82C593.56,746.81 549.64,747.13 505.88,746.32C481.85,745.86 457.65,745.86 433.62,746.32C428.17,746.42 422.29,748.05 416.97,747.28C417.47,741.27 440.54,691.87 444.8,682.15C448.19,674.39 451.34,665.2 460.15,662.28C467.53,659.84 528.54,663.99 542.27,661.6C539.2,652.24 533.43,643.41 529.77,634.1C524.16,619.84 519.43,604.44 518.19,589.12C517.83,584.62 518.4,579.79 517.56,575.44C507.88,573.59 484.28,575.32 473.12,575.32C450.81,575.32 432.57,576.07 411.1,583.17C366.65,597.89 349.41,639.98 333.73,679.85C325.11,701.75 316.58,723.71 307.98,745.6C298.31,770.18 289.08,795.01 278.87,819.35C276.48,825.06 267.58,845.08 267.47,849.81C272.65,852.09 305.75,850.68 313.88,850.68C351.49,850.68 389,850.18 426.62,850.18C486.96,850.18 547.29,850.18 607.62,850.18C627.04,850.18 646.46,850.18 665.88,850.18C676.15,850.18 686.66,850.75 696.88,849.93C769.37,844.05 827.71,818.66 874.63,760.91C919.39,705.83 942.87,620.97 937.18,550.62C935.31,527.62 929.64,504.98 920.84,483.6C906.55,448.92 879.18,421.35 846.9,403.21C807.05,380.8 768.5,382.56 724.62,382.56C676.62,382.56 628.62,382.56 580.62,382.56C564.33,382.56 477.98,381.26 469.34,382.97Z';

/** Official EvroDent D mark as inline SVG (html2canvas-safe). */
export function evrodentMarkSvg({ width = 44, height = 32, fill = '#002B68' } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 751 549" width="${width}" height="${height}" role="img" aria-label="EvroDent" data-invoice-logo="evrodent"><title>EvroDent</title><g transform="translate(-227,-342)"><path fill="${fill}" fill-rule="evenodd" d="${MARK_PATH}"/></g></svg>`;
}

export const EVRODENT_MARK_PATH = MARK_PATH;

/** Clinic-uploaded logo if it is a usable image URL / data URI. */
export function usableClinicLogo(logo) {
  let raw = String(logo || '').trim();
  if (!raw) return '';
  if (raw.startsWith('[EXT]')) {
    const end = raw.indexOf('[/EXT]');
    raw = end >= 0 ? raw.slice(end + 6).trim() : '';
    if (!raw) return '';
  }
  if (raw.startsWith('data:image/')) return raw;
  if (raw.startsWith('blob:')) return raw;
  if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/')) return raw;
  if (/^[A-Za-z0-9+/=\s]+$/.test(raw) && raw.replace(/\s/g, '').length > 80) {
    return `data:image/png;base64,${raw.replace(/\s/g, '')}`;
  }
  return '';
}

export function resolveInvoiceLogo(logo) {
  return usableClinicLogo(logo) || EVRODENT_MARK_SRC;
}

/** Print-window markup: custom clinic image, else inline EvroDent SVG. */
export function invoiceBrandMarkHtml(logo, { width = 44, height = 32 } = {}) {
  const custom = usableClinicLogo(logo);
  if (custom) {
    const safe = custom.replace(/"/g, '&quot;');
    return `<img src="${safe}" alt="EvroDent" width="${width}" height="${height}" data-invoice-logo="clinic" style="display:block;width:${width}px;height:${height}px;object-fit:contain"/>`;
  }
  return evrodentMarkSvg({ width, height });
}
