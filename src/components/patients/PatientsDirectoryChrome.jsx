import { Calendar, Search, SlidersHorizontal, X } from 'lucide-react';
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
    <div className="patients-directory space-y-2">
      <div className="patients-directory-search-row" data-testid="patients-search-row">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder={t('patients.searchNamePhoneId')}
            className="patients-directory-search w-full min-w-0 pl-8 pr-8 text-[13px] font-semibold placeholder:font-medium placeholder:text-slate-400"
          />
          {search ? (
            <button
              type="button"
              onClick={() => onSearch('')}
              className="compact-hit absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:text-slate-600"
              aria-label={t('common.clear')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </label>
        <div className="flex shrink-0 items-center gap-1.5">{actions}</div>
      </div>

      {doctorChip}

      <div className="patients-directory-pills" role="tablist" aria-label={t('patients.filterPill')} data-testid="patients-filter-pills">
        <button
          type="button"
          role="tab"
          aria-selected={allActive}
          onClick={onSelectAll}
          className={`compact-hit patients-directory-pill ${allActive ? 'is-active' : ''}`}
        >
          {t('patients.allWithCount', { count: allCount })}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={recentActive}
          onClick={onSelectRecent}
          className={`compact-hit patients-directory-pill ${recentActive ? 'is-active' : ''}`}
        >
          <Calendar className="h-3 w-3" aria-hidden="true" />
          {t('patients.lastVisit')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filterActive || filtersOpen}
          onClick={onToggleFilters}
          className={`compact-hit patients-directory-pill ${filterActive || filtersOpen ? 'is-active' : ''}`}
        >
          <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
          {t('patients.filterPill')}
        </button>
      </div>

      {filtersOpen ? <div className="patients-directory-filter-panel">{filterPanel}</div> : null}

      {children}
    </div>
  );
}
