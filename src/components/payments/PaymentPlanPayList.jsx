// Add-payment modal: unpaid treatment plans + services.
// Phone: stacked selectable cards so long names wrap horizontally.
// Wide modal: 5-column table with a shrink-safe name column.
import { FileText } from 'lucide-react';

function AmountCell({ label, value, className }) {
  return (
    <span className={`payment-plan-amount ${className}`}>
      <span className="payment-plan-amount-label">{label}</span>
      <span className="payment-plan-amount-value whitespace-nowrap tabular-nums">{value}</span>
    </span>
  );
}

export default function PaymentPlanPayList({
  payRows,
  selectedInvoiceId,
  selectedServiceKeys,
  selectionRemaining,
  onTogglePlan,
  onToggleService,
  onOpenInvoice,
  formatMoneyDigits,
  t,
}) {
  return (
    <div className="payment-plan-list rounded-lg border border-slate-200 overflow-hidden bg-white" data-payment-plan-list="true">
      <div className="payment-plan-table-head bg-slate-100/80 text-[9px] font-black text-slate-500 uppercase tracking-wider">
        <span />
        <span className="min-w-0">{t('payments.colService')}</span>
        <span className="text-right whitespace-nowrap">{t('payments.colPrice')}</span>
        <span className="text-right whitespace-nowrap">{t('payments.colPaid')}</span>
        <span className="text-right whitespace-nowrap">{t('payments.colRemaining')}</span>
      </div>
      <div className="payment-plan-list-body max-h-[min(210px,26vh)] overflow-y-auto divide-y divide-slate-100">
        {payRows.map((row) => {
          const planSelected = String(selectedInvoiceId) === String(row.plan.id);
          const planName = row.plan.name || t('patientProfile.treatmentPlanSingular', 'Davolash rejasi');
          return (
            <div key={row.plan.id}>
              <div
                onClick={() => onTogglePlan(row)}
                className={`payment-plan-row cursor-pointer text-[11px] tabular-nums transition-colors ${
                  planSelected ? 'bg-emerald-50' : 'bg-slate-50/60 hover:bg-emerald-50/60'
                }`}
                title={t('payments.selectPlanHint')}
                data-payment-plan-row="true"
              >
                <input
                  type="checkbox"
                  checked={planSelected}
                  onChange={() => onTogglePlan(row)}
                  onClick={(e) => e.stopPropagation()}
                  className="payment-plan-check w-3.5 h-3.5 accent-teal-600 cursor-pointer"
                  aria-label={planName}
                />
                <div className="payment-plan-title min-w-0">
                  <span
                    className="payment-plan-name wrap-words min-w-0 line-clamp-2 break-words font-black text-slate-800"
                    title={planName}
                    data-payment-plan-name="true"
                  >
                    {planName}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenInvoice(row.plan);
                    }}
                    className="payment-plan-invoice shrink-0 flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-teal-50 border border-teal-100 text-[#0d9488] text-[8px] font-black uppercase tracking-wide hover:bg-teal-100 active:scale-95 transition-all"
                  >
                    <FileText className="w-2.5 h-2.5" />
                    {t('common.invoice', 'Faktura')}
                  </button>
                </div>
                <div className="payment-plan-amounts">
                  <AmountCell
                    label={t('payments.colPrice')}
                    value={formatMoneyDigits(row.total)}
                    className="text-right font-bold text-slate-700"
                  />
                  <AmountCell
                    label={t('payments.colPaid')}
                    value={formatMoneyDigits(row.paid)}
                    className="text-right font-bold text-emerald-600"
                  />
                  <AmountCell
                    label={t('payments.colRemaining')}
                    value={formatMoneyDigits(row.remaining)}
                    className="text-right font-black text-rose-500"
                  />
                </div>
              </div>
              {row.services.map((svc) => {
                const checked = selectedServiceKeys.includes(svc.key);
                return (
                  <label
                    key={svc.key}
                    className={`payment-plan-service cursor-pointer text-[11px] tabular-nums transition-colors ${
                      checked ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                    }`}
                    data-payment-plan-service="true"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleService(svc)}
                      className="payment-plan-check w-3.5 h-3.5 accent-teal-600 cursor-pointer"
                    />
                    <span
                      className="payment-plan-name wrap-words min-w-0 line-clamp-2 break-words font-semibold text-slate-700"
                      title={svc.name}
                      data-payment-service-name="true"
                    >
                      {svc.name}
                    </span>
                    <div className="payment-plan-amounts">
                      <AmountCell
                        label={t('payments.colPrice')}
                        value={formatMoneyDigits(svc.price)}
                        className="text-right text-slate-600"
                      />
                      <AmountCell
                        label={t('payments.colPaid')}
                        value={svc.paid > 0 ? formatMoneyDigits(svc.paid) : '—'}
                        className="text-right text-emerald-600"
                      />
                      <AmountCell
                        label={t('payments.colRemaining')}
                        value={formatMoneyDigits(svc.remaining)}
                        className="text-right font-bold text-rose-500"
                      />
                    </div>
                  </label>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1 px-2 py-1 bg-slate-50 border-t border-slate-200 text-[10px] font-bold text-slate-500">
        <span className="min-w-0 wrap-words">
          {selectedServiceKeys.length > 0
            ? `${t('payments.selectedServices')}: ${selectedServiceKeys.length}`
            : (selectedInvoiceId ? t('payments.planSelected') : t('payments.freeAmountHint'))}
        </span>
        {selectionRemaining > 0 && (
          <span className="font-black text-slate-700 whitespace-nowrap tabular-nums">
            {t('payments.selectedRemaining')}: {formatMoneyDigits(selectionRemaining)}
          </span>
        )}
      </div>
    </div>
  );
}
