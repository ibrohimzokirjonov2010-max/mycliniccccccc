import { useState } from 'react';
import './compact.css';

export function ListCard({ avatar, title, subtitle, trailing, menu, onClick, children }) {
  return (
    <article
      onClick={onClick}
      className="mb-2 flex h-16 items-center gap-2 overflow-hidden rounded-xl border border-[#E3E8EF] bg-white px-3"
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

export function KpiCard({ label, value, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} className="flex min-h-16 min-w-0 flex-col justify-center rounded-xl border border-[#E3E8EF] bg-slate-50 px-3 py-2 text-left md:min-h-[88px]">
      <p className="whitespace-normal text-[11px] font-semibold uppercase leading-tight text-slate-500 [overflow-wrap:normal] [word-break:normal]">{label}</p>
      <p className="mt-1 whitespace-normal text-[15px] font-semibold leading-tight text-slate-900 [overflow-wrap:normal] [word-break:normal] md:text-[20px]">{value}</p>
    </Tag>
  );
}

export function PageHeader({ title, subtitle, action, overflow = [] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-3 flex flex-col items-stretch gap-2 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between">
      <div className="min-w-0">
        <h1 className="whitespace-normal text-[20px] font-semibold text-slate-900 [overflow-wrap:normal] [word-break:normal]">{title}</h1>
        {subtitle ? <p className="whitespace-normal text-[13px] text-slate-500 [overflow-wrap:normal] [word-break:normal]">{subtitle}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {action}
        {overflow.length > 0 ? (
          <div className="relative">
            <button
              type="button"
              aria-label="Yana"
              aria-expanded={open}
              onClick={() => setOpen((value) => !value)}
              className="grid h-11 w-11 place-items-center rounded-xl border border-[#E3E8EF] bg-white text-[20px] text-slate-700"
            >
              ⋯
            </button>
            {open ? (
              <div className="absolute right-0 z-30 mt-1 min-w-[160px] rounded-xl border border-[#E3E8EF] bg-white p-1 shadow-sm">
                {overflow.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    className="block w-full rounded-lg px-3 py-2 text-left text-[14px] font-semibold text-slate-800"
                    onClick={() => { setOpen(false); item.onClick(); }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function PrimaryAdd({ children, onClick, testId }) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-[14px] font-semibold text-white"
    >
      {children}
    </button>
  );
}

export function CardMenu({ actions = [] }) {
  const [open, setOpen] = useState(false);
  if (!actions.length) return null;
  return (
    <div className="relative" onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        aria-label="Amallar"
        className="grid h-10 w-10 place-items-center rounded-xl border border-[#E3E8EF] bg-white text-[18px] text-slate-700"
        onClick={() => setOpen((value) => !value)}
      >
        ⋮
      </button>
      {open ? (
        <div className="absolute right-0 z-30 mt-1 min-w-[160px] rounded-xl border border-[#E3E8EF] bg-white p-1 shadow-sm">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[14px] font-semibold text-slate-800"
              onClick={() => { setOpen(false); action.onClick(); }}
            >
              {action.icon}
              {action.label}
            </button>
          ))}
        </div>
      ) : null}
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
          onClick={(event) => { event.stopPropagation(); action.onClick(event); }}
          className="grid h-10 w-10 place-items-center rounded-xl border border-[#E3E8EF] bg-white text-slate-700"
        >
          {action.icon}
        </button>
      ))}
    </div>
  );
}
