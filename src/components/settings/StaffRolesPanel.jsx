import { useState } from 'react';
import { Shield } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { useTranslation } from '@/i18n/LanguageContext';
import { PAGE_ACCESS, readPageAccess } from '@/lib/pageAccess';
import { formatDoctorName } from '@/lib/displayText';

const ROLES = ['admin', 'doctor', 'receptionist'];

/**
 * Admin editor for staff role and page permissions.
 * Doctor finance pages stay closed unless this panel sets page_access to true.
 * The route guard in roleNav is unchanged. Password is never read or written here.
 */
export default function StaffRolesPanel({ users = [], currentUserId, onChanged }) {
  const { t } = useTranslation();
  const [busyId, setBusyId] = useState('');

  const save = async (user, patch) => {
    setBusyId(user.id);
    try {
      const rest = { ...patch };
      delete rest.password;
      await base44.auth.updateUser(user.id, rest);
      toast.success(t('settings.roles.saved', 'Huquqlar saqlandi'));
      onChanged?.();
    } catch (error) {
      toast.error(error?.message || t('common.errorSave', 'Saqlashda xatolik'));
    } finally {
      setBusyId('');
    }
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm" data-testid="staff-roles-panel">
      <div className="flex items-center gap-2.5 border-b border-slate-300 bg-slate-100 px-4 py-3">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white">
          <Shield className="h-4 w-4" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-slate-900">{t('settings.roles.title', 'Lavozim va huquqlar')}</h3>
          <p className="text-[11px] font-medium text-slate-500">{t('settings.roles.hint', 'Shifokor to‘lov va qarz sahifasini ochiq ko‘rmaydi. Shu yerda yoqilsa, faqat shu xodim uchun ochiladi.')}</p>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <th className="px-3 py-2">{t('staff.full_name', 'Xodim')}</th>
              <th className="px-3 py-2">{t('staff.role', 'Lavozim')}</th>
              <th className="px-3 py-2">{t('settings.roles.pages', 'Sahifalar')}</th>
            </tr>
          </thead>
          <tbody>
            {(users || []).map((user) => {
              const access = readPageAccess(user);
              const self = String(user.id) === String(currentUserId);
              return (
                <tr key={user.id} className="border-b border-slate-100 align-top">
                  <td className="px-3 py-2 font-bold text-slate-800">{formatDoctorName(user.full_name || user.name) || user.username}</td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={t('staff.role', 'Lavozim')}
                      disabled={busyId === user.id || self}
                      value={user.role || 'doctor'}
                      onChange={(event) => save(user, { role: event.target.value, page_access: access })}
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
                    >
                      {ROLES.map((role) => (
                        <option key={role} value={role}>{t(`staff.roles.${role}`, role)}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1.5">
                      {PAGE_ACCESS.map((page) => {
                        const on = access[page.key] === true;
                        return (
                          <button
                            key={page.key}
                            type="button"
                            disabled={busyId === user.id}
                            onClick={() => save(user, { page_access: { ...access, [page.key]: !on } })}
                            className={on
                              ? 'rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700'
                              : 'rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-500'}
                          >
                            {t(`settings.access.${page.key}`, page.label)}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
