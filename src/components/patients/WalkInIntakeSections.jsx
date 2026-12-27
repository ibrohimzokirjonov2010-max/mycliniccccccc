import { useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageContext';
import { cn, formatMoneyAmount } from '@/lib/utils';
import {
  WALK_IN_PAY_METHODS,
  filterWalkInServices,
  parseWalkInPaidAmount,
  walkInDebt,
  walkInServicesTotal,
} from '@/lib/walkInBilling';

export default function WalkInIntakeSections({
  services = [],
  selected = [],
  onAdd,
  onRemove,
  paidRaw,
  onPaidRawChange,
  method,
  onMethodChange,
  compact = false,
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const blurTimer = useRef(null);
  const selectedIds = useMemo(() => selected.map((row) => row.id), [selected]);
  const suggestions = useMemo(
    () => filterWalkInServices(services, query, selectedIds),
    [services, query, selectedIds],
  );
  const total = walkInServicesTotal(selected);
  const parsed = parseWalkInPaidAmount(paidRaw, total);
  const paid = parsed.ok ? parsed.paid : 0;
  const debt = walkInDebt(total, paid);
  const showPay = selected.length > 0;

  const pick = (service) => {
    onAdd?.(service);
    setQuery('');
    setOpen(true);
  };

  return (
    <div className={cn('space-y-3', compact ? '' : 'mt-1')} data-testid="walkin-intake">
      <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5" data-testid="walkin-services">
        <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500 mb-2">
          {t('patients.quick.servicesTitle')}
        </p>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            data-testid="walkin-service-search"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 120); }}
            placeholder={t('patients.quick.servicesSearch')}
            className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-[14px] font-semibold text-slate-900 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
            autoComplete="off"
          />
          {open && (
            <div
              className="absolute left-0 right-0 top-[calc(100%+4px)] z-[230] max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg"
              data-testid="walkin-service-suggest"
              onMouseDown={(e) => e.preventDefault()}
            >
              {suggestions.length === 0 ? (
                <p className="px-3 py-2.5 text-[12px] font-medium text-slate-400">
                  {services.length === 0 ? t('patients.quick.priceListEmpty') : t('patients.quick.servicesNoMatch')}
                </p>
              ) : suggestions.map((service) => (
                <button
                  key={service.id}
                  type="button"
                  data-testid="walkin-service-option"
                  data-service-name={service.name}
                  onClick={() => pick(service)}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-emerald-50"
                >
                  <span className="truncate text-[13px] font-bold text-slate-800">{service.name}</span>
                  <span className="shrink-0 text-[12px] font-black tabular-nums text-emerald-700">
                    {formatMoneyAmount(Number(service.price) || 0)} {t('common.currency')}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        {selected.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2.5" data-testid="walkin-service-chips">
            {selected.map((service) => (
              <span
                key={service.id}
                data-testid="walkin-service-chip"
                className="inline-flex items-center gap-1.5 max-w-full px-2.5 py-1 rounded-full border border-emerald-200 bg-emerald-50 text-[12px] font-bold text-emerald-800"
              >
                <span className="truncate">{service.name}</span>
                <span className="tabular-nums text-emerald-700">{formatMoneyAmount(Number(service.price) || 0)}</span>
                <button
                  type="button"
                  data-testid="walkin-service-remove"
                  aria-label={t('patients.quick.removeService')}
                  onClick={() => onRemove?.(service.id)}
                  className="w-4 h-4 rounded-full flex items-center justify-center text-emerald-700 hover:bg-emerald-100"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      {showPay && (
        <section className="rounded-2xl border border-slate-200 bg-white p-3.5" data-testid="walkin-payment">
          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500 mb-2">
            {t('patients.quick.paymentTitle')}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="block">
              <span className="block text-[11px] font-bold text-slate-500 mb-1">{t('patients.quick.paidNow')}</span>
              <input
                data-testid="walkin-paid-amount"
                inputMode="decimal"
                value={paidRaw}
                onChange={(e) => onPaidRawChange?.(e.target.value)}
                className={cn(
                  'w-full h-11 px-3 rounded-xl border bg-slate-50 text-[14px] font-black tabular-nums text-slate-900 outline-none focus:bg-white focus:ring-2',
                  parsed.ok ? 'border-slate-200 focus:border-emerald-400 focus:ring-emerald-100' : 'border-rose-300 focus:border-rose-400 focus:ring-rose-100',
                )}
              />
            </label>
            <div>
              <span className="block text-[11px] font-bold text-slate-500 mb-1">{t('patients.quick.payMethod')}</span>
              <div className="flex flex-wrap gap-1.5" data-testid="walkin-pay-methods">
                {WALK_IN_PAY_METHODS.map((item) => {
                  const on = method === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      data-testid={`walkin-pay-${item.value}`}
                      onClick={() => onMethodChange?.(item.value)}
                      className={cn(
                        'px-2.5 py-1.5 rounded-full border text-[11px] font-bold transition-colors',
                        on ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100',
                      )}
                    >
                      {on ? '✓ ' : ''}{t(item.labelKey)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          {!parsed.ok && (
            <p className="mt-2 text-[12px] font-bold text-rose-600" data-testid="walkin-paid-error">
              {parsed.reason === 'exceeds' ? t('patients.quick.paidExceedsTotal') : t('patients.quick.paidInvalid')}
            </p>
          )}
          <div className="mt-3 grid grid-cols-3 gap-2" data-testid="walkin-pay-summary">
            <div className="rounded-xl bg-slate-50 px-2.5 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t('common.total')}</p>
              <p className="text-[13px] font-black tabular-nums text-slate-900">{formatMoneyAmount(total)}</p>
            </div>
            <div className="rounded-xl bg-emerald-50 px-2.5 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">{t('patients.quick.paidNow')}</p>
              <p className="text-[13px] font-black tabular-nums text-emerald-800">{formatMoneyAmount(paid)}</p>
            </div>
            <div className={cn('rounded-xl px-2.5 py-2', debt > 0 ? 'bg-amber-50' : 'bg-slate-50')}>
              <p className={cn('text-[10px] font-bold uppercase tracking-wider', debt > 0 ? 'text-amber-600' : 'text-slate-400')}>
                {t('patients.quick.remainingDebt')}
              </p>
              <p className={cn('text-[13px] font-black tabular-nums', debt > 0 ? 'text-amber-800' : 'text-slate-700')}>
                {formatMoneyAmount(debt)}
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
