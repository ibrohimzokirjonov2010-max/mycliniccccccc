/** Desktop and mobile implants share one route, so a saved "show all" must mean the same thing. */

const DESKTOP_TABS = new Set(['all', 'incomplete', 'implant', 'formik', 'extra', 'control', 'analytics']);

export function isAllBrands(value) {
  return value == null || value === '' || value === 'all';
}

/** A mobile tab value such as "list" must not hide the desktop table. */
export function desktopImplantTab(value) {
  return DESKTOP_TABS.has(value) ? value : 'all';
}

/** A desktop tab value such as "all" must still open the mobile list. */
export function mobileImplantTab(value) {
  return value === 'stats' ? 'stats' : 'list';
}

export function implantMatchesBrand(implant, selected, names = []) {
  if (isAllBrands(selected)) return true;
  const firm = implant?.firma === 'Boshqa' ? (implant?.firma_custom || '') : (implant?.firma || '');
  return firm === selected || (names || []).includes(selected);
}
