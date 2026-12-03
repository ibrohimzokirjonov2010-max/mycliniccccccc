/** Public webhook address. This is the app server, not the database REST API. */
export function leadWebhookUrl(origin) {
  const base = String(origin || '').trim().replace(/\/$/, '');
  return `${base}/api/webhooks/leads`;
}
