import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { effectiveRole } from '@/lib/staffRole';

const PAGES = [
  ['Bemorlar', 'admin', 'doctor', 'receptionist', 'viewer'],
  ['Uchrashuvlar', 'admin', 'doctor', 'receptionist', 'viewer'],
  ['Xizmatlar', 'admin', 'receptionist'],
  ['Ombor', 'admin', 'receptionist'],
  ["To'lovlar", 'admin', 'receptionist'],
  ['Qarzlar', 'admin', 'receptionist'],
  ['Hisobot', 'admin', 'viewer'],
  ['Xodimlar', 'admin'],
  ['Xarajat', 'admin'],
  ['Ish haqi', 'admin'],
  ['Audit', 'admin', 'viewer'],
  ['Kassa yopish', 'admin', 'viewer'],
];

const LABEL = { admin: 'Egasi', doctor: 'Shifokor', receptionist: 'Qabulxona', viewer: 'Nazoratchi' };

export default function Permissions() {
  const { user } = useAuth();
  const role = effectiveRole(user);
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <h1 className="text-xl font-black text-slate-900">Huquqlar</h1>
      <p className="text-sm text-slate-500">Sizning rolingiz: {LABEL[role] || role || '—'}. Yozish nazoratchi uchun serverda yopiq.</p>
      <table className="w-full border-collapse overflow-hidden rounded-xl bg-white text-sm">
        <thead>
          <tr className="bg-slate-50 text-left">
            <th className="p-2">Bo'lim</th>
            {Object.entries(LABEL).map(([id, label]) => <th key={id} className="p-2">{label}</th>)}
          </tr>
        </thead>
        <tbody>
          {PAGES.map(([name, ...roles]) => (
            <tr key={name} className="border-t border-slate-100">
              <td className="p-2 font-semibold">{name}</td>
              {Object.keys(LABEL).map((id) => (
                <td key={id} className="p-2">{roles.includes(id) ? 'Ha' : '—'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AuditLog() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let gone = false;
    base44.entities.AuditLog.list('-created_at', 100)
      .then((data) => { if (!gone) setRows(data || []); })
      .catch((err) => { if (!gone) setError(err?.message || 'Audit yuklanmadi'); });
    return () => { gone = true; };
  }, []);
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <h1 className="text-xl font-black text-slate-900">Audit</h1>
      <p className="text-sm text-slate-500">Kim qaysi jadvalda nima qildi. Ism va telefon yozilmaydi.</p>
      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {rows == null && !error && <div className="h-24 animate-pulse rounded-xl bg-slate-100" />}
      {rows && rows.length === 0 && <p className="text-sm text-slate-500">Hali yozuv yo'q.</p>}
      {rows && rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.id} className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
              <b>{row.action}</b> · {row.entity} · {row.record_id || '—'}
              <div className="text-xs text-slate-500">{row.actor_role || '—'} · {row.created_at || ''}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
