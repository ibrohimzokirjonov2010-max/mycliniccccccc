import { useState } from 'react';
import { Shield } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { assertWriteSucceeded, userFacingWriteError } from '@/api/entityWrite';
import { useTranslation } from '@/i18n/LanguageContext';
import { PAGE_ACCESS, readPageAccess } from '@/lib/pageAccess';
import { formatDoctorName } from '@/lib/displayText';
import { STAFF_ROLES, defaultPageAccessForRole } from '@/lib/staffRoles';
import { appearsOnSchedule, canToggleScheduleVisibility } from '@/lib/scheduleDoctors';

const ROLES = STAFF_ROLES;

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
      const saved = await base44.auth.updateUser(user.id, rest, { silent: true });
      assertWriteSucceeded(saved);
      if (!saved?.id) throw new Error(t('common.errorSave'));
      toast.success(t('settings.roles.saved'));
      onChanged?.();
    } catch (error) {
      console.error('Staff roles save error:', error);
      toast.error(userFacingWriteError(error, t('common.saveFailedRetry')));
    } finally {
      setBusyId('');
    }
  };

  const staffName = (user) => formatDoctorName(user.full_name || user.name) || user.username;

  const roleSelect = (user, access, self) => (
    <select
      aria-label={t('staff.role')}
      disabled={busyId === user.id || self}
      value={user.role || 'doctor'}
      onChange={(event) => {
        const role = event.target.value;
        const nextAccess = role === 'assistant' && Object.keys(access || {}).length === 0
          ? defaultPageAccessForRole('assistant')
          : access;
        save(user, { role, page_access: nextAccess });
      }}
      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold md:h-8 md:w-auto md:rounded-lg md:px-2"
    >
      {ROLES.map((role) => (
        <option key={role} value={role}>{t(`staff.roles.${role}`)}</option>
      ))}
    </select>
  );

  const scheduleToggle = (user) => {
    if (!canToggleScheduleVisibility(user)) return null;
    const on = appearsOnSchedule(user);
    return (
      <button
        type="button"
        data-testid="show-on-schedule"
        disabled={busyId === user.id}
        onClick={() => save(user, { show_on_schedule: !on })}
        className={on
          ? 'min-h-9 rounded-full bg-sky-50 px-3 py-1.5 text-[11px] font-bold text-sky-700 md:min-h-0 md:px-2 md:py-1 md:text-[10px]'
          : 'min-h-9 rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-500 md:min-h-0 md:px-2 md:py-1 md:text-[10px]'}
      >
        {t('settings.staff.showOnSchedule')}
      </button>
    );
  };

  const pageToggles = (user, access) => (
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
              ? 'min-h-9 rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-700 md:min-h-0 md:px-2 md:py-1 md:text-[10px]'
              : 'min-h-9 rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-500 md:min-h-0 md:px-2 md:py-1 md:text-[10px]'}
          >
            {t(`settings.access.${page.key}`)}
          </button>
        );
      })}
    </div>
  );

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm" data-testid="staff-roles-panel">
      <div className="flex items-start gap-2.5 border-b border-slate-300 bg-slate-100 px-4 py-3">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
          <Shield className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900">{t('settings.roles.title')}</h3>
          <p className="text-[11px] font-medium leading-snug text-slate-500">{t('settings.roles.hint')}</p>
        </div>
      </div>

      <div className="divide-y divide-slate-100 md:hidden" data-testid="staff-roles-cards">
        {(users || []).map((user) => {
          const access = readPageAccess(user);
          const self = String(user.id) === String(currentUserId);
          return (
            <article key={user.id} className="space-y-3 px-4 py-3">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">{t('staff.full_name')}</p>
                <p className="truncate text-sm font-bold text-slate-800">{staffName(user)}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">{t('staff.role')}</p>
                {roleSelect(user, access, self)}
              </div>
              {scheduleToggle(user)}
              <div className="space-y-1.5">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">{t('settings.roles.pages')}</p>
                {pageToggles(user, access)}
              </div>
            </article>
          );
        })}
        {(users || []).length === 0 && (
          <p className="px-4 py-6 text-center text-sm text-slate-400">{t('common.noData')}</p>
        )}
      </div>

      <div className="hidden overflow-x-auto md:block" data-testid="staff-roles-table">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <th className="px-3 py-2">{t('staff.full_name')}</th>
              <th className="px-3 py-2">{t('staff.role')}</th>
              <th className="px-3 py-2">{t('settings.staff.showOnSchedule')}</th>
              <th className="px-3 py-2">{t('settings.roles.pages')}</th>
            </tr>
          </thead>
          <tbody>
            {(users || []).map((user) => {
              const access = readPageAccess(user);
              const self = String(user.id) === String(currentUserId);
              return (
                <tr key={user.id} className="border-b border-slate-100 align-top">
                  <td className="px-3 py-2 font-bold text-slate-800">{staffName(user)}</td>
                  <td className="px-3 py-2">
                    {roleSelect(user, access, self)}
                  </td>
                  <td className="px-3 py-2">
                    {scheduleToggle(user) || <span className="text-slate-300">—</span>}
                  </td>
                  <td className="px-3 py-2">
                    {pageToggles(user, access)}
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
