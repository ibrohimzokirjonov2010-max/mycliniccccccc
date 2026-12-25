/** Client-side filter for the appointment service list. No network. */

export function autoCategorizeAppointmentService(name) {
  const n = name?.toLowerCase() || '';
  if (n.includes('olish') || n.includes('sug\'urish') || n.includes('implant') || n.includes('xirurg') || n.includes('anesteziya')) return 'XIRURGIYA'; // i18n-allow: stored catalog match
  if (n.includes('karonka') || n.includes('protez') || n.includes('vinir') || n.includes('sirkoniy') || n.includes('ko\'prik')) return 'ORTOPEDIYA'; // i18n-allow: stored catalog match
  if (n.includes('breket') || n.includes('reteyner') || n.includes('plastinka') || n.includes('ortodont')) return 'ORTODONTIYA';
  return 'TERAPIYA( ENDO +PLOMBA)';
}

function serviceCategory(service) {
  return service?.category || autoCategorizeAppointmentService(service?.name);
}

/**
 * Dedupes by name+price (same rule as the appointment modal), then filters
 * by a name query and an optional category. Categories are the full deduped
 * set so chips stay available while a search is typed.
 */
export function filterAppointmentServices(services, { query = '', category = '' } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const catFilter = String(category || '').trim();
  const seen = new Set();
  const categories = [];
  const catSeen = new Set();
  const groups = new Map();

  (services || []).forEach((service) => {
    if (!service?.name) return;
    const uniqueKey = `${String(service.name).toLowerCase().trim()}_${service.price}`;
    if (seen.has(uniqueKey)) return;
    seen.add(uniqueKey);
    const cat = serviceCategory(service);
    if (!catSeen.has(cat)) {
      catSeen.add(cat);
      categories.push(cat);
    }
    if (catFilter && cat !== catFilter) return;
    if (q && !String(service.name).toLowerCase().includes(q)) return;
    if (!groups.has(cat)) groups.set(cat, []);
    groups.get(cat).push(service);
  });

  return { groups: [...groups.entries()], categories };
}
