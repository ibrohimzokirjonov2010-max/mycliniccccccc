import { useEffect, useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { cashDayTotals, dayIsClosed, tashkentDay } from '@/lib/cashDay';
import { isClinicAdmin } from '@/lib/staffRole';
import { formatCurrency } from '@/lib/utils';

function todayKey() {
  return tashkentDay(new Date());
}

export default function CashClose() {
  const { user } = useAuth();
  const [day, setDay] = useState(todayKey);
  const [payments, setPayments] = useState(null);
  const [closes, setCloses] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const canClose = isClinicAdmin(user);

  const load = async () => {
    const [pays, days] = await Promise.all([
      base44.entities.Payment.list('-date', 500),
      base44.entities.CashDay.list('-day', 60),
    ]);
    setPayments(pays || []);
    setCloses(days || []);
  };

  useEffect(() => {
    let gone = false;
    load().catch((err) => { if (!gone) setError(err?.message || 'Kassa yuklanmadi'); });
    return () => { gone = true; };
  }, []);

  const totals = useMemo(() => cashDayTotals(payments || [], day), [payments, day]);
  const closed = dayIsClosed(closes, day);
  const closedRow = closes.find((row) => String(row?.day || '').slice(0, 10) === day && row?.closed_at);

  const closeDay = async () => {
    if (!canClose || closed) return;
    setBusy(true);
    setError('');
    try {
      await base44.entities.CashDay.create({
        clinic_id: user?.clinic_id,
        day,
        cash_total: totals.cash,
        card_total: totals.card,
        closed_at: new Date().toISOString(),
        closed_by: user?.id || '',
      });
      await load();
    } catch (err) {
      const raw = String(err?.message || '');
      setError(/23505|duplicate key|allaqachon mavjud/i.test(raw) ? 'Bu kun allaqachon yopilgan' : (raw || "Yopib bo'lmadi"));
    } finally {
      setBusy(false);
    }
  };

  const closedDays = closes.filter((row) => row?.closed_at);

  return (
    <div className="mx-auto max-w-lg space-y-4 p-4">
      <h1 className="text-xl font-black text-slate-900">Kunlik kassa</h1>
      <label className="block text-sm font-semibold text-slate-600">
        Kun
        <input type="date" value={day} onChange={(e) => setDay(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3" />
      </label>
      {payments == null && !error && <div className="h-24 animate-pulse rounded-xl bg-slate-100" />}
      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {payments && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p>Naqd: <b>{formatCurrency(totals.cash)}</b></p>
          <p>Karta: <b>{formatCurrency(totals.card)}</b></p>
          <p className="mt-2">Jami: <b>{formatCurrency(totals.total)}</b></p>
          {closed ? (
            <div className="mt-3 space-y-2">
              <p className="text-sm font-bold text-emerald-700">Bu kun yopilgan. Shu sanadagi to'lov o'zgarmaydi.</p>
              {canClose && closedRow?.id && (
                <button type="button" disabled={busy} onClick={async () => {
                  setBusy(true);
                  setError('');
                  try {
                    await base44.entities.CashDay.update(closedRow.id, { closed_at: null, closed_by: null });
                    await load();
                  } catch (err) {
                    setError(err?.message || 'Ochib bo\'lmadi');
                  } finally {
                    setBusy(false);
                  }
                }} className="h-11 w-full rounded-xl border border-slate-300 font-bold text-slate-800 disabled:opacity-50">
                  Kunni qayta ochish
                </button>
              )}
            </div>
          ) : canClose ? (
            <button type="button" disabled={busy} onClick={closeDay} className="mt-3 h-11 w-full rounded-xl bg-slate-900 font-bold text-white disabled:opacity-50">
              Kunni yopish
            </button>
          ) : (
            <p className="mt-3 text-sm text-slate-500">Yopish faqat egasi uchun.</p>
          )}
        </div>
      )}
      {closedDays.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-black text-slate-800">Yopilgan kunlar</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {closedDays.map((row) => (
              <li key={row.id || row.day}>{tashkentDay(row.day) || String(row.day).slice(0, 10)}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
