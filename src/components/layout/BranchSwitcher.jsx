import { useState } from 'react';
import { Building2, Check, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useTranslation } from '@/i18n/LanguageContext';
import { useClinicBranches } from '@/hooks/useClinicBranches';
import BranchCreateDialog from '@/components/layout/BranchCreateDialog';

export default function BranchSwitcher({ compact = false }) {
  const { t } = useTranslation();
  const { canSwitch, canManage, branches, active, switchTo, create } = useClinicBranches();
  const [createOpen, setCreateOpen] = useState(false);
  if (!canSwitch || !branches.length) return null;

  const pick = (id) => {
    switchTo(id);
    toast.success(t('settings.branches.switched', 'Filial almashtirildi'));
  };

  const currentName = active?.is_all
    ? t('settings.branches.all', 'Barcha filiallar')
    : ((active?.name === 'Asosiy filial' ? t('settings.branches.primaryBranch') : active?.name) || t('settings.branches.current', 'Joriy filial'));

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={t('settings.branches.current', 'Joriy filial')}
            data-testid="branch-switcher"
            className={compact
              ? 'inline-flex w-full min-w-0 max-w-full items-center gap-1.5 rounded-lg text-left'
              : 'inline-flex min-h-11 min-w-0 max-w-[16rem] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2 text-left'}
          >
            {compact ? null : (
              <span className="shrink-0 rounded-md bg-[#0b3550] px-1.5 py-0.5 text-xs font-bold uppercase tracking-wide text-white">
                {t('plan.premium')}
              </span>
            )}
            <Building2 className="h-3.5 w-3.5 shrink-0 text-[#1499AD]" />
            <span className="min-w-0 flex-1 truncate text-xs font-bold leading-tight text-slate-800">{currentName}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuItem onSelect={() => pick('all')} data-testid="branch-option-all">
            <Check className={active?.is_all ? 'text-[#1499AD]' : 'opacity-0'} />
            <span className="truncate">{t('settings.branches.all', 'Barcha filiallar')}</span>
          </DropdownMenuItem>
          {branches.map((branch) => {
            const selected = !active?.is_all && String(branch.id) === String(active?.id);
            return (
              <DropdownMenuItem key={branch.id} onSelect={() => pick(branch.id)} data-testid={`branch-option-${branch.id}`}>
                <Check className={selected ? 'text-[#1499AD]' : 'opacity-0'} />
                <span className="truncate">{branch.name}</span>
              </DropdownMenuItem>
            );
          })}
          {canManage && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setCreateOpen(true)} data-testid="branch-add">
                <span>{t('settings.branches.addMenu', "+ Filial qo'shish")}</span>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {canManage && (
        <BranchCreateDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          onCreate={create}
          branches={branches}
        />
      )}
    </>
  );
}
