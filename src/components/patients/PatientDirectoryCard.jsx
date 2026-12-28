import { Calendar, ChevronRight, Phone } from 'lucide-react';
import PersonAvatar from '@/components/ui/PersonAvatar';
import { patientListStatusLabelKey } from '@/lib/patientListStatus';

export default function PatientDirectoryCard({
  t,
  name,
  phone,
  photo,
  statusKey,
  debtText,
  lastVisit,
  onOpen,
  onCall,
  actions,
}) {
  const statusClass = `patients-directory-status is-${statusKey || 'active'}`;
  return (
    <article
      className="patients-directory-card cursor-pointer active:scale-[0.995] transition-transform"
      onClick={onOpen}
    >
      <div className="patients-directory-card-grid">
        <div className="flex min-w-0 items-center gap-2.5">
          <PersonAvatar
            name={name}
            src={photo}
            className="h-12 w-12 text-[13px] bg-[#EAF7F9] text-[#0E7A8A]"
          />
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-extrabold leading-tight text-slate-900 break-words">{name}</h3>
            <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[12.5px] font-semibold text-slate-600">
              <Phone className="h-3.5 w-3.5 shrink-0 text-[#1499AD]" aria-hidden="true" />
              {onCall ? (
                <button
                  type="button"
                  className="min-w-0 break-all text-left"
                  onClick={(event) => { event.stopPropagation(); onCall(); }}
                >
                  {phone}
                </button>
              ) : (
                <span className="min-w-0 break-all">{phone}</span>
              )}
            </p>
            <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5">
              <span className={statusClass}>
                <i className="dot" aria-hidden="true" />
                <span className="truncate">{t(patientListStatusLabelKey(statusKey))}</span>
              </span>
              {debtText ? (
                <span className="max-w-full rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                  {debtText}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="patients-directory-card-meta">
          <div className="patients-directory-divider" aria-hidden="true" />
          <div className="min-w-[4.7rem] text-right">
            <p className="flex items-center justify-end gap-1 text-[10px] font-semibold text-slate-400">
              <Calendar className="h-3 w-3 shrink-0 text-[#1499AD]" aria-hidden="true" />
              <span className="truncate">{t('patients.lastVisit')}</span>
            </p>
            <p className="mt-0.5 text-[13px] font-extrabold tabular-nums text-slate-800">{lastVisit}</p>
          </div>
          {actions ? (
            <div className="patients-directory-card-actions flex items-center gap-0.5" onClick={(event) => event.stopPropagation()}>
              {actions}
            </div>
          ) : null}
          <ChevronRight className="h-4 w-4 shrink-0 text-[#1499AD]" aria-hidden="true" />
        </div>
      </div>
    </article>
  );
}
