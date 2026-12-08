import './compact.css';

export function ListCard({ avatar, title, subtitle, trailing, menu, onClick, children }) {
  return (
    <article
      onClick={onClick}
      className="mb-2 flex min-h-16 max-h-[88px] items-center gap-2 rounded-xl border border-[#E3E8EF] bg-white px-3 py-2"
    >
      {avatar}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold leading-tight text-slate-900">{title}</div>
        {subtitle ? <div className="mt-0.5 truncate text-[13px] text-slate-500">{subtitle}</div> : null}
        {children}
      </div>
      {trailing}
      {menu}
    </article>
  );
}

export function KpiCard({ label, value }) {
  return (
    <div className="flex h-16 min-w-0 flex-col justify-center rounded-xl border border-[#E3E8EF] bg-slate-50 px-3 md:h-[88px]">
      <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 truncate text-[18px] font-semibold text-slate-900 md:text-[20px]">{value}</p>
    </div>
  );
}

export function PageHeader({ title, action }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h1 className="min-w-0 truncate text-[20px] font-semibold text-slate-900">{title}</h1>
      {action}
    </div>
  );
}

export function IconActionRow({ actions = [] }) {
  return (
    <div className="mt-2 flex items-center gap-2">
      {actions.map((action) => (
        <button
          key={action.label}
          type="button"
          aria-label={action.label}
          onClick={action.onClick}
          className="grid h-10 w-10 place-items-center rounded-xl border border-[#E3E8EF] bg-white text-slate-700"
        >
          {action.icon}
        </button>
      ))}
    </div>
  );
}
