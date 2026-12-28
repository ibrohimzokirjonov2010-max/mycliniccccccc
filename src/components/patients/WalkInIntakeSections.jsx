import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search } from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageContext';
import { cn, formatMoneyAmount } from '@/lib/utils';
import {
  WALK_IN_PAY_METHODS,
  filterWalkInServices,
  findExactWalkInService,
  formatWalkInAmountDisplay,
  nextWalkInAmountInput,
  parseWalkInChargeAmount,
  restoreWalkInAmountCaret,
} from '@/lib/walkInBilling';

function dropdownBox(anchor) {
  if (!anchor || typeof window === 'undefined') return null;
  const rect = anchor.getBoundingClientRect();
  const gap = 4;
  const maxH = 208;
  const spaceBelow = window.innerHeight - rect.bottom - gap;
  const spaceAbove = rect.top - gap;
  const openUp = spaceBelow < 140 && spaceAbove > spaceBelow;
  const height = Math.min(maxH, Math.max(96, openUp ? spaceAbove : spaceBelow));
  return {
    position: 'fixed',
    left: Math.max(8, rect.left),
    width: Math.min(rect.width, window.innerWidth - 16),
    zIndex: 420,
    pointerEvents: 'auto',
    maxHeight: height,
    ...(openUp
      ? { bottom: window.innerHeight - rect.top + gap }
      : { top: rect.bottom + gap }),
  };
}

export default function WalkInIntakeSections({
  services = [],
  serviceName = '',
  onServiceNameChange,
  amountRaw = '',
  onAmountRawChange,
  method = 'Cash',
  onMethodChange,
  onPickService,
  compact = false,
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState(null);
  const blurTimer = useRef(null);
  const inputRef = useRef(null);
  const amountInputRef = useRef(null);
  const pendingAmountCaret = useRef(null);
  const payRef = useRef(null);
  const nameRef = useRef(serviceName);
  const amountRef = useRef(amountRaw);
  nameRef.current = serviceName;
  amountRef.current = amountRaw;
  const suggestions = useMemo(
    () => filterWalkInServices(services, serviceName),
    [services, serviceName],
  );
  const amountDisplay = formatWalkInAmountDisplay(amountRaw);
  const parsed = parseWalkInChargeAmount(amountDisplay);
  const showPay = parsed.ok && parsed.amount > 0;
  const query = String(serviceName || '').trim();
  const showSuggest = open && (query.length > 0 || services.length > 0);

  const place = () => setBox(dropdownBox(inputRef.current));

  useLayoutEffect(() => {
    if (!showSuggest) return undefined;
    place();
    const onWin = () => place();
    window.addEventListener('resize', onWin);
    window.addEventListener('scroll', onWin, true);
    return () => {
      window.removeEventListener('resize', onWin);
      window.removeEventListener('scroll', onWin, true);
    };
  }, [showSuggest, serviceName, suggestions.length]);

  useEffect(() => () => { if (blurTimer.current) clearTimeout(blurTimer.current); }, []);

  useLayoutEffect(() => {
    if (pendingAmountCaret.current == null || !amountInputRef.current) return;
    const caret = pendingAmountCaret.current;
    pendingAmountCaret.current = null;
    restoreWalkInAmountCaret(amountInputRef.current, caret);
  }, [amountDisplay]);

  useEffect(() => {
    if (!showPay) return;
    payRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [showPay]);

  const clearBlurTimer = () => {
    if (blurTimer.current) {
      clearTimeout(blurTimer.current);
      blurTimer.current = null;
    }
  };

  const pick = (service) => {
    clearBlurTimer();
    onPickService?.(service);
    setOpen(false);
  };

  const commitTypedName = () => {
    const typed = inputRef.current?.value ?? nameRef.current;
    const exact = findExactWalkInService(services, typed);
    if (exact) onPickService?.(exact, { keepAmount: Boolean(String(amountRef.current || '').trim()) });
  };

  const amountFieldClass = compact
    ? 'wiz-input !pl-3 !pr-12'
    : 'flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 pr-12 text-sm outline-none focus:border-slate-400';
  const labelClass = compact
    ? 'wiz-label'
    : 'text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block';

  const changeAmount = (event) => {
    const incoming = event.target.value;
    const caret = typeof event.target.selectionStart === 'number' ? event.target.selectionStart : incoming.length;
    const inputType = event.nativeEvent?.inputType || '';
    const next = nextWalkInAmountInput(amountDisplay, incoming, caret, inputType);
    pendingAmountCaret.current = next.caret;
    onAmountRawChange?.(next.value);
  };

  return (
    <div className={cn(compact ? 'space-y-3' : 'mt-1')} data-testid="walkin-intake" data-walk-in-simple="1">
      <div className={cn('grid gap-3', compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2')}>
        <div className="min-w-0">
          <p className={labelClass}>{t('common.service')}</p>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              ref={inputRef}
              data-testid="walkin-service-search"
              value={serviceName}
              onChange={(e) => { clearBlurTimer(); onServiceNameChange?.(e.target.value); setOpen(true); }}
              onFocus={() => { clearBlurTimer(); setOpen(true); place(); }}
              onBlur={() => {
                clearBlurTimer();
                blurTimer.current = setTimeout(() => {
                  setOpen(false);
                  commitTypedName();
                }, 120);
              }}
              placeholder={t('patients.quick.servicePlaceholder')}
              className={cn(
                compact
                  ? 'wiz-input'
                  : 'flex h-9 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-slate-400',
              )}
              autoComplete="off"
            />
          </div>
        </div>
        <div className="min-w-0">
          <p className={labelClass}>{t('patients.quick.amountLabel')}</p>
          <div className="relative">
            <input
              ref={amountInputRef}
              data-testid="walkin-paid-amount"
              inputMode="numeric"
              autoComplete="off"
              value={amountDisplay}
              onChange={changeAmount}
              placeholder={t('patients.quick.amountPlaceholder')}
              className={cn(
                amountFieldClass,
                'tabular-nums font-semibold',
                parsed.ok ? '' : 'border-rose-400',
              )}
            />
            <span
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-400"
              data-testid="walkin-amount-currency"
            >
              {t('common.currency')}
            </span>
          </div>
          {!parsed.ok && (
            <p className="mt-1 text-[11px] font-bold text-rose-600" data-testid="walkin-paid-error">
              {t('patients.quick.amountInvalid')}
            </p>
          )}
        </div>
      </div>

      {showPay && (
        <div ref={payRef} className="mt-2 mb-1 flex flex-wrap gap-1.5" data-testid="walkin-pay-methods">
          {WALK_IN_PAY_METHODS.map((item) => {
            const on = method === item.value;
            return (
              <button
                key={item.value}
                type="button"
                data-testid={`walkin-pay-${item.value}`}
                onClick={() => onMethodChange?.(item.value)}
                className={cn(
                  'px-2.5 py-1 rounded-full border text-[11px] font-bold transition-colors',
                  on ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100',
                )}
              >
                {t(item.labelKey)}
              </button>
            );
          })}
        </div>
      )}

      {showSuggest && box && typeof document !== 'undefined' && createPortal(
        <div
          className="overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg"
          style={box}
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
        </div>,
        document.body,
      )}
    </div>
  );
}
