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
      data-testid="patient-directory-card"
    >
      <div className="patients-directory-card-top">
        <PersonAvatar
          name={name}
          src={photo}
          className="h-[38px] w-[38px] text-xs font-semibold bg-[#EAF7F9] text-[#0E7A8A]"
        />
        <div className="patients-directory-card-identity">
          <h3 className="truncate text-[15px] font-semibold leading-tight text-slate-900">{name}</h3>
          <p className="mt-0.5 flex min-w-0 items-center gap-1 text-[12.5px] font-medium text-slate-500">
            <Phone className="h-3 w-3 shrink-0 text-[#1499AD]" aria-hidden="true" />
            {onCall ? (
              <button
                type="button"
                className="compact-hit min-w-0 truncate text-left"
                onClick={(event) => { event.stopPropagation(); onCall(); }}
              >
                {phone}
              </button>
            ) : (
              <span className="min-w-0 truncate">{phone}</span>
            )}
          </p>
        </div>
        <div className="patients-directory-card-badges">
          <span className={statusClass}>
            <i className="dot" aria-hidden="true" />
            <span>{t(patientListStatusLabelKey(statusKey))}</span>
          </span>
          {debtText ? (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold leading-tight text-amber-800">
              {debtText}
            </span>
          ) : null}
        </div>
      </div>

      <div className="patients-directory-card-footer">
        <p className="patients-directory-card-visit">
          <Calendar className="h-3 w-3 shrink-0 text-[#1499AD]" aria-hidden="true" />
          <span className="truncate">{t('patients.lastVisit')}: {lastVisit}</span>
        </p>
        <div className="patients-directory-card-actions">
          {actions ? (
            <div onClick={(event) => event.stopPropagation()}>
              {actions}
            </div>
          ) : null}
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#1499AD]" aria-hidden="true" />
        </div>
      </div>
    </article>
  );
}
