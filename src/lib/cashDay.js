/** End-of-day till: cash and card totals, then the day is frozen. */

function dayKey(value) {
  return String(value || '').slice(0, 10);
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
