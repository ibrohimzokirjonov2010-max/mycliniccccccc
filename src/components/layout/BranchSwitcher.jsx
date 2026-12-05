import { Building2 } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '@/i18n/LanguageContext';
import { useClinicBranches } from '@/hooks/useClinicBranches';

export default function BranchSwitcher({ compact = false }) {
  const { t } = useTranslation();
  const { allowed, branches, active, switchTo } = useClinicBranches();
  if (!allowed || !branches.length) return null;

  return (
    <label
      className={compact
        ? 'inline-flex min-w-0 items-center gap-1.5'
        : 'inline-flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1'}
      data-testid="branch-switcher"
    >
      <span className="shrink-0 rounded-md bg-[#0b3550] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-white">
        Premium
      </span>
      <Building2 className="h-3.5 w-3.5 shrink-0 text-[#1499AD]" />
      <select
        aria-label={t('settings.branches.current', 'Joriy filial')}
        value={active?.is_all ? 'all' : (active?.id || '')}
        onChange={(event) => {
          switchTo(event.target.value);
          toast.success(t('settings.branches.switched', 'Filial almashtirildi'));
        }}
        className="max-w-[9.5rem] truncate bg-transparent text-xs font-bold text-slate-800 outline-none sm:max-w-[14rem]"
      >
        <option value="all">{t('settings.branches.all', 'Barcha filiallar')}</option>
        {branches.map((branch) => (
          <option key={branch.id} value={branch.id}>{branch.name}</option>
        ))}
      </select>
    </label>
  );
}
