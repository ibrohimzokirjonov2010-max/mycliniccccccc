/**
 * Website integration is connected only after a real booking/lead, a saved
 * website URL, or a successful connection check. A new clinic stays ready.
 */
export function websiteIntegrationStatus({
  activity,
  testOk = false,
  websiteUrl = '',
} = {}) {
  const bookings = Number(activity?.bookings) || 0;
  const leadCount = Number(activity?.leadCount) || 0;
  const url = String(websiteUrl || '').trim();
  const connected = Boolean(testOk || bookings > 0 || leadCount > 0 || url);
  if (connected) {
    return {
      connected: true,
      badge: 'ULANDI',
      detail: 'Sayt ulangan',
      tone: 'connected',
    };
  }
  return {
    connected: false,
    badge: 'ULANMAGAN',
    detail: 'Ulanishga tayyor',
    tone: 'ready',
  };
}
