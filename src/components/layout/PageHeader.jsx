import { cn } from '@/lib/utils';

export function PageFrame({ children, className }) {
  return (
    <div className={cn('w-full space-y-4 pb-24 sm:pb-8', className)}>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, icon: Icon, className }) {
  return (
    <header className={cn('flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between', className)}>
      <div className="min-w-0">
        <h1 className="flex items-center gap-2 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
          {Icon ? <Icon className="h-6 w-6 shrink-0" aria-hidden /> : null}
          <span className="min-w-0 truncate">{title}</span>
        </h1>
        {subtitle ? <p className="mt-1 text-xs font-semibold text-slate-500">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function PageSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Yuklanmoqda">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-12 animate-pulse rounded-xl bg-slate-100" />
      ))}
    </div>
  );
}
