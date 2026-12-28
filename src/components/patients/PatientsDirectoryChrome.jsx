import { Calendar, Search, SlidersHorizontal, Users, X } from 'lucide-react';
import { ToothIcon } from '@/components/landing/landingIcons';
import './patientsDirectory.css';

export default function PatientsDirectoryChrome({
  t,
  search,
  onSearch,
  allCount,
  allActive,
  recentActive,
  filterActive,
  filtersOpen,
  onSelectAll,
  onSelectRecent,
  onToggleFilters,
  filterPanel,
  doctorChip,
  actions,
  children,
}) {
  return (
    <div className="patients-directory space-y-3">
      <section className="patients-directory-hero">
        <div className="relative z-[1] flex min-w-0 items-center gap-3 pr-[4.6rem]">
          <div className="patients-directory-hero-icon" aria-hidden="true">
            <Users className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-[22px] font-black tracking-tight text-slate-900 sm:text-2xl">
              {t('patients.title')}
            </h1>
            <p className="mt-0.5 text-[12px] sm:text-[13px] font-semibold leading-snug text-[#0E7A8A]">
              {t('patients.listManageSubtitle')}
            </p>
          </div>
        </div>
        <div className="patients-directory-hero-accent" aria-hidden="true">
          <ToothIcon className="h-full w-full" strokeWidth={1.6} />
          <span className="patients-directory-hero-plus">
            <span className="text-[15px] font-black leading-none">+</span>
          </span>
        </div>
      </section>

      <div className="patients-directory-search-row flex min-w-0 items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder={t('patients.searchNamePhoneId')}
            className="patients-directory-search w-full min-w-0 pl-10 pr-9 text-[13px] sm:text-[14px] font-semibold placeholder:font-medium placeholder:text-slate-400"
          />
          {search ? (
            <button
              type="button"
              onClick={() => onSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:text-slate-600"
              aria-label={t('common.clear')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </label>
        <div className="flex shrink-0 items-center gap-1.5">{actions}</div>
      </div>

      {doctorChip}

      <div className="patients-directory-pills" role="tablist" aria-label={t('patients.filterPill')}>
        <button
          type="button"
          role="tab"
          aria-selected={allActive}
          onClick={onSelectAll}
          className={`patients-directory-pill ${allActive ? 'is-active' : ''}`}
        >
          {t('patients.allWithCount', { count: allCount })}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={recentActive}
          onClick={onSelectRecent}
          className={`patients-directory-pill ${recentActive ? 'is-active' : ''}`}
        >
          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
          {t('patients.lastVisit')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filterActive || filtersOpen}
          onClick={onToggleFilters}
          className={`patients-directory-pill ${filterActive || filtersOpen ? 'is-active' : ''}`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          {t('patients.filterPill')}
        </button>
      </div>

      {filtersOpen ? <div className="patients-directory-filter-panel">{filterPanel}</div> : null}

      {children}
    </div>
  );
}
