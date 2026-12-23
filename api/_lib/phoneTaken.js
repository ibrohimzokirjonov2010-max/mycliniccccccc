import { canonicalPhone, phoneKey } from '../../src/lib/phoneNumber.js';

/** True when an owner or staff row already uses this Uzbek phone. */
export async function phoneTaken(sb, phone) {
  const canonical = canonicalPhone(phone);
  const key = phoneKey(phone);
  const tail = key.length >= 9 ? key.slice(-9) : key;
  if (!tail) return { taken: false };
  const query = sb.from('users').select('id,phone');
  const filtered = typeof query.ilike === 'function' ? query.ilike('phone', `%${tail}%`) : query;
  const limited = typeof filtered.limit === 'function' ? filtered.limit(30) : filtered;
  const { data, error } = await limited;
  if (error) return { error };
  const hit = (data || []).find((row) => phoneKey(row.phone) === key || row.phone === canonical);
  return { taken: Boolean(hit) };
}
