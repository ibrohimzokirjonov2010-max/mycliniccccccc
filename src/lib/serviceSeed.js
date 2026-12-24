/** Catalog rows the clinic has not priced yet must not be auto-inserted. */
export function isSeedableService(service) {
  return Number(service?.price) > 0;
}

export function seedableServices(services = []) {
  return (services || []).filter(isSeedableService);
}
