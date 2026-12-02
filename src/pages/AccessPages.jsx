import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { NAV_ACCESS, ROLE_LABEL, effectiveRole } from '@/lib/staffRole';
import { formatClinicDateTime } from '@/lib/clinicTime';
import { auditActionLabel } from '@/lib/auditLabel';

export default function Permissions() {
  const { user } = useAuth();
  const role = effectiveRole(user);
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <h1 className="text-xl font-black text-slate-900">Huquqlar</h1>
      <p className="text-sm text-slate-500">Sizning rolingiz: {ROLE_LABEL[role] || role || '—'}. Yozish nazoratchi uchun serverda yopiq.</p>
      <table className="w-full border-collapse overflow-hidden rounded-xl bg-white text-sm">
        <thead>
          <tr className="bg-slate-50 text-left">
            <th className="p-2">Bo'lim</th>
            {Object.entries(ROLE_LABEL).map(([id, label]) => <th key={id} className="p-2">{label}</th>)}
          </tr>
        </thead>
        <tbody>
          {NAV_ACCESS.map((page) => (
            <tr key={page.path} className="border-t border-slate-100">
              <td className="p-2 font-semibold">{page.label}</td>
              {Object.keys(ROLE_LABEL).map((id) => (
                <td key={id} className="p-2">{page.roles.includes(id) ? 'Ha' : '—'}</td>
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
  const [names, setNames] = useState({ users: {}, patients: {} });
  const [error, setError] = useState('');
  useEffect(() => {
    let gone = false;
    Promise.all([
      base44.entities.AuditLog.list('-created_at', 100),
      base44.entities.User.list('name', 200).catch(() => []),
      base44.entities.Patient.list('full_name', 300).catch(() => []),
    ]).then(([data, users, patients]) => {
      if (gone) return;
      const userMap = {};
      for (const row of users || []) userMap[String(row.id)] = row.name || row.full_name || '';
      const patientMap = {};
      for (const row of patients || []) patientMap[String(row.id)] = row.full_name || row.name || '';
      setNames({ users: userMap, patients: patientMap });
      setRows(data || []);
    }).catch((err) => { if (!gone) setError(err?.message || 'Audit yuklanmadi'); });
    return () => { gone = true; };
  }, []);

  const recordName = (row) => {
    const id = String(row?.record_id || '');
    if (!id) return '—';
    if (row.entity === 'patients') return names.patients[id] || '—';
    if (row.entity === 'users') return names.users[id] || '—';
    return names.patients[id] || names.users[id] || '—';
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4">
      <h1 className="text-xl font-black text-slate-900">Audit</h1>
      <p className="text-sm text-slate-500">Vaqt Toshkent bo'yicha. Ism jadvaldan o'qiladi, audit yozuviga yozilmaydi.</p>
      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {rows == null && !error && <div className="h-24 animate-pulse rounded-xl bg-slate-100" />}
      {rows && rows.length === 0 && <p className="text-sm text-slate-500">Hali yozuv yo'q.</p>}
      {rows && rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-2">Vaqt</th>
                <th className="p-2">Xodim</th>
                <th className="p-2">Amal</th>
                <th className="p-2">Kim / nima</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-slate-100">
                  <td className="p-2 whitespace-nowrap">{formatClinicDateTime(row.created_at)}</td>
                  <td className="p-2">{names.users[String(row.actor_id || '')] || '—'}</td>
                  <td className="p-2">{auditActionLabel(row)}</td>
                  <td className="p-2">{recordName(row)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
