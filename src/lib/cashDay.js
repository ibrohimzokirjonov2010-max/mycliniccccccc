/** End-of-day till: cash and card totals, then the day is frozen. */

/** Calendar day in Asia/Tashkent. A date-only value is already that day. */
export function tashkentDay(value) {
  if (value == null || value === '') return '';
  if (value instanceof Date) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tashkent',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(value);
  }
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 10);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tashkent',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function dayKey(value) {
  return tashkentDay(value);
}

function isCard(method) {
  const m = String(method || '').toLowerCase();
  return m.includes('card') || m.includes('karta') || m.includes('humo') || m.includes('uzcard') || m.includes('click') || m.includes('payme');
}

function isCash(method) {
  const m = String(method || '').toLowerCase();
  return !m || m === 'cash' || m === 'naqd' || m === '—';
}

export function cashDayTotals(payments, day) {
  const key = dayKey(day);
  let cash = 0;
  let card = 0;
  for (const row of payments || []) {
    if (dayKey(row?.date || row?.created_at) !== key) continue;
    const type = String(row?.type || 'income').toLowerCase();
    if (type && type !== 'income') continue;
    const amount = Math.abs(Number(row?.amount) || 0);
    if (isCard(row?.method)) card += amount;
    else if (isCash(row?.method)) cash += amount;
  }
  return { cash, card, total: cash + card };
}

export function dayIsClosed(closes, day) {
  const key = dayKey(day);
  return (closes || []).some((row) => dayKey(row?.day) === key && row?.closed_at);
}
