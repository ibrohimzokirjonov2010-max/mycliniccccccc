/** DB-backed counters. The in-memory Map in http.js does not survive a serverless cold start. */
export async function consumeDbLimit(sb, { bucket, subject, limit, windowSeconds, minGapSeconds = 0 }) {
  if (!sb?.rpc) return { ok: false, unavailable: true };
  const { data, error } = await sb.rpc('consume_rate_limit', {
    p_bucket: String(bucket || '').slice(0, 80),
    p_subject: String(subject || '').slice(0, 200),
    p_limit: Number(limit) || 0,
    p_window_seconds: Number(windowSeconds) || 60,
    p_min_gap_seconds: Number(minGapSeconds) || 0,
  });
  if (error || !data || typeof data !== 'object') return { ok: false, unavailable: true };
  return data;
}
