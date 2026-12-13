import { forwardRef } from 'react';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n/LanguageContext';

const SHORT_ADD = { uz: 'Yangi', ru: 'Новый', en: 'New' };

export function PageFrame({ children, className }) {
  return (
    <div className={cn('w-full space-y-4 pb-24 sm:pb-8', className)}>
      {children}
    </div>
  );
}

/**
 * Title on the left, actions on the right, on every width.
 * The title truncates so a compact action never overlaps it.
 */
export function PageHeader({ title, subtitle, actions, icon: Icon, className, titleClassName, children }) {
  return (
    <header className={cn('flex min-w-0 flex-row items-center justify-between gap-2', className)}>
      <div className="min-w-0 flex-1">
        {children ?? (
          <>
            <h1 className={cn('flex min-w-0 items-center gap-2 text-xl font-black tracking-tight text-slate-900 sm:text-2xl', titleClassName)}>
              {Icon ? <Icon className="h-6 w-6 shrink-0" aria-hidden /> : null}
              <span className="min-w-0 truncate">{title}</span>
            </h1>
            {subtitle ? <p className="mt-1 truncate text-xs font-semibold text-slate-500">{subtitle}</p> : null}
          </>
        )}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
    </header>
  );
}

/**
 * Compact primary create control for a page title row.
 * Visible text stays short (default "Yangi"); pass ariaLabel with the full action name.
 * Below 360px the label is visually hidden and the control is icon-only.
 */
export const HeaderAction = forwardRef(function HeaderAction({
  label,
  ariaLabel,
  icon: Icon = Plus,
  className,
  type = 'button',
  children,
  ...props
}, ref) {
  const { language } = useTranslation();
  const visible = label ?? children ?? SHORT_ADD[language] ?? SHORT_ADD.uz;
  const name = ariaLabel || (typeof visible === 'string' ? visible : undefined);
  return (
    <button
      ref={ref}
      type={type}
      aria-label={name}
      className={cn(
        'inline-flex h-10 max-h-10 min-h-9 shrink-0 items-center justify-center gap-1 rounded-xl border-0 bg-[#1499AD] px-3 text-[13px] font-bold leading-none text-white shadow-sm shadow-[#1499AD]/20 transition-[background-color,transform] duration-150',
        'hover:bg-[#0E7A8A] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
        'max-[359px]:w-10 max-[359px]:gap-0 max-[359px]:px-0',
        className,
      )}
      {...props}
    >
      {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
      {visible != null && visible !== false ? (
        <span className="max-[359px]:sr-only">{visible}</span>
      ) : null}
    </button>
  );
});

export function PageSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Yuklanmoqda">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-12 animate-pulse rounded-xl bg-slate-100" />
      ))}
    </div>
  );
}
