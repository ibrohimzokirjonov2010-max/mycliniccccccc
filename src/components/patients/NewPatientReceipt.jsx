import { useEffect, useRef } from 'react';
import { useEscapeDialogScrollLock } from '@/hooks/useEscapeDialogScrollLock';
import { useBackClose } from '@/hooks/useBackClose';
import { createPortal } from 'react-dom';
import { Printer, Download, X } from 'lucide-react';
import { formatCurrency } from '@/lib/utils';
import InvoiceBrandMark from '@/components/invoices/InvoiceBrandMark';
import './newPatientReceipt.css';

const FALLBACK_MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];

let receiptPrintTimer = 0;
let receiptPrintCleanup = null;

export function formatReceiptDate(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${date.getFullYear()}`;
}

export function monthName(date, t) {
  const months = t?.('common.months');
  const list = Array.isArray(months) && months.length >= 12 ? months : FALLBACK_MONTHS;
  return list[date.getMonth()];
}

/** Print only the portaled patient receipt. Does not run when the overlay opens. */
export function printNewPatientReceipt() {
  if (typeof window === 'undefined' || typeof window.print !== 'function') return false;
  const root = document.documentElement;
  if (receiptPrintCleanup) receiptPrintCleanup();
  const cleanup = () => {
    root.classList.remove('printing-new-patient-receipt');
    window.removeEventListener('afterprint', cleanup);
    if (receiptPrintTimer) {
      window.clearTimeout(receiptPrintTimer);
      receiptPrintTimer = 0;
    }
    receiptPrintCleanup = null;
  };
  receiptPrintCleanup = cleanup;
  root.classList.add('printing-new-patient-receipt');
  window.addEventListener('afterprint', cleanup);
  receiptPrintTimer = window.setTimeout(cleanup, 8000);
  window.print();
  return true;
}

export function NewPatientReceiptTeaser({
  patientName,
  dateLabel,
  receiptNo,
  rows = [],
  dueTotal = 0,
  invoiceLabel,
  openLabel,
  totalLabel,
  onOpen,
}) {
  const preview = rows.slice(0, 3);
  const extra = rows.length - preview.length;

  return (
    <button
      type="button"
      data-testid="new-patient-receipt-teaser"
      onClick={onOpen}
      className="w-full text-left bg-white border border-slate-200 rounded-xl p-3 shadow-sm hover:border-emerald-300 hover:bg-emerald-50/30 transition-colors cursor-pointer"
    >
      <div className="flex flex-col gap-2 min-[400px]:flex-row min-[400px]:items-start min-[400px]:justify-between">
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold tracking-[0.14em] uppercase text-emerald-600">{invoiceLabel}</p>
          <p className="text-sm font-bold text-slate-900 wrap-words leading-normal">{patientName || '—'}</p>
          <p className="text-[11px] text-slate-500 wrap-words leading-normal">{dateLabel} · № {receiptNo}</p>
        </div>
        <div className="flex items-center justify-between gap-3 min-[400px]:flex-col min-[400px]:items-end shrink-0">
          <div className="text-left min-[400px]:text-right">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 leading-normal max-w-[11rem]">{totalLabel}</p>
            <p className="text-base font-black text-slate-900 tabular-nums leading-normal">
              {formatCurrency(dueTotal || 0)}
            </p>
          </div>
          <span className="inline-flex items-center h-7 px-2.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold whitespace-nowrap">
            {openLabel}
          </span>
        </div>
      </div>
      {preview.length > 0 && (
        <ul className="mt-2.5 pt-2 border-t border-slate-100 space-y-1">
          {preview.map((row) => (
            <li key={row.key} className="flex items-baseline justify-between gap-3 text-[12px]">
              <span className="min-w-0 wrap-words text-slate-700 font-medium leading-normal">
                {row.name}
                {row.tooth ? <span className="text-slate-400 font-normal"> · {row.tooth}</span> : null}
              </span>
              <span className="shrink-0 font-bold tabular-nums text-slate-900">{formatCurrency(row.price || 0)}</span>
            </li>
          ))}
          {extra > 0 && (
            <li className="text-[11px] font-semibold text-slate-400">+{extra}</li>
          )}
        </ul>
      )}
    </button>
  );
}

function ReceiptPaperMobile({ t, clinicInfo, patientName, patientPhone, dateLabel, timeLabel, receiptNo, rows, treatmentName, servicesTotal, discountAmount, discountPercent, advanceTotal, dueTotal, doctorName }) {
  return (
    <div id="new-patient-receipt" className="bg-white invoice-paper" data-receipt-variant="mobile">
      <div className="px-4 pt-5 pb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <InvoiceBrandMark logo={clinicInfo?.logo} className="w-11 h-8 mt-0.5" />
          <div className="min-w-0">
            <p className="text-[15px] font-bold text-slate-900 wrap-words leading-normal">{clinicInfo?.name || 'EvroDent'}</p>
            <p className="text-[10.5px] font-semibold text-emerald-600 uppercase tracking-wide leading-normal">{t('patients.wizard.invoice')}</p>
          </div>
        </div>
        <div className="text-right text-[11px] text-slate-600 shrink-0 max-w-[48%] leading-normal">
          {clinicInfo?.phone ? <p className="wrap-words">📞 {clinicInfo.phone}</p> : null}
          {clinicInfo?.address ? <p className="wrap-words">📍 {clinicInfo.address}</p> : null}
        </div>
      </div>
      <div className="text-center pb-3">
        <h3 className="text-[16px] font-extrabold text-slate-900 tracking-wide uppercase leading-normal">{t('patients.wizard.invoice')}</h3>
        <span className="inline-block mt-1 text-[11.5px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full leading-normal" data-testid="receipt-no">№ {receiptNo}</span>
      </div>
      <div className="px-4 py-4 grid grid-cols-2 gap-x-3 gap-y-3.5 border-y border-slate-100">
        <div>
          <p className="text-[10.5px] text-slate-500 leading-normal">{t('common.date')}:</p>
          <p className="text-[13px] font-bold text-slate-900 leading-normal wrap-words">{dateLabel} {timeLabel}</p>
        </div>
        <div className="min-w-0">
          <p className="text-[10.5px] text-slate-500 leading-normal">Bemor:</p>
          <p className="text-[13px] font-bold text-slate-900 wrap-words leading-normal">{patientName}</p>
          {patientPhone ? <p className="text-[11.5px] text-slate-500 leading-normal wrap-words">{patientPhone}</p> : null}
        </div>
        <div className="min-w-0">
          <p className="text-[10.5px] text-slate-500 leading-normal">{t('implants.doctor')}:</p>
          <p className="text-[13px] font-bold text-slate-900 wrap-words leading-normal" data-testid="invoice-doctor">{doctorName || '—'}</p>
        </div>
        <div className="min-w-0">
          <p className="text-[10.5px] text-slate-500 leading-normal">{t('patients.wizard.treatmentPlan')}:</p>
          <p className="text-[13px] font-bold text-slate-900 wrap-words leading-normal">{treatmentName}</p>
        </div>
      </div>
      <div className="px-3 pt-3">
        <table className="w-full text-left text-[12px]">
          <thead><tr className="bg-slate-50 text-slate-600"><th className="py-2 pl-2 w-6 font-semibold">#</th><th className="py-2 font-semibold">Xizmat nomi</th><th className="py-2 font-semibold">Tish</th><th className="py-2 pr-2 font-semibold text-right">Narxi</th></tr></thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.key} className="border-b border-slate-100">
                <td className="py-2 pl-2 text-slate-500 align-top">{i + 1}</td>
                <td className="py-2 text-slate-800 wrap-words leading-normal">{row.name}</td>
                <td className="py-2 text-slate-700 whitespace-nowrap align-top">{row.tooth ? `#${String(row.tooth).match(/\d+/)?.[0] || row.tooth}` : '—'}</td>
                <td className="py-2 pr-2 text-right font-semibold text-slate-900 whitespace-nowrap tabular-nums align-top">{formatCurrency(row.price || 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="px-4 pt-3 space-y-1.5 text-[12.5px] leading-normal">
        <div className="flex justify-between gap-3"><span className="text-slate-600">{t('patients.wizard.services')} jami:</span><span className="font-bold text-slate-900 tabular-nums" data-testid="receipt-services-total">{formatCurrency(servicesTotal || 0)}</span></div>
        <div className="flex justify-between gap-3"><span className="text-slate-600">{t('patients.wizard.discount')}{discountPercent > 0 ? ` (${discountPercent}%)` : ''}:</span><span className="font-bold text-slate-900 tabular-nums" data-testid="receipt-discount">{discountAmount > 0 ? `-${formatCurrency(discountAmount)}` : formatCurrency(0)}</span></div>
        <div className="flex justify-between gap-3"><span className="text-slate-600">To'langan:</span><span className="font-bold text-slate-900 tabular-nums">{formatCurrency(advanceTotal || 0)}</span></div>
      </div>
      <div className="mx-3 mt-3 rounded-xl bg-emerald-50 px-3 py-3 flex items-center justify-between gap-3 receipt-total-bar-mobile">
        <span className="text-[13px] font-bold text-slate-900 leading-normal">Jami to'lov (qarz):</span>
        <span className="text-[18px] font-extrabold text-emerald-700 tabular-nums leading-normal" data-testid="receipt-due">{formatCurrency(dueTotal || 0)}</span>
      </div>
      <div className="px-3 pt-4 pb-1 grid grid-cols-2 gap-2.5 border-t border-dashed border-slate-200 mt-4">
        <div className="min-h-16 rounded-xl border border-slate-200 px-2.5 pt-2 text-[10.5px] text-slate-500 leading-normal">{t('patients.wizard.doctorSignature')}</div>
        <div className="min-h-16 rounded-xl border border-slate-200 px-2.5 pt-2 text-[10.5px] text-slate-500 leading-normal">{t('patients.wizard.patientSignature')}</div>
      </div>
      <div className="m-3 rounded-xl bg-blue-50 px-3 py-2.5 text-[11px] text-slate-600 flex gap-2 leading-normal">
        <span className="w-4 h-4 rounded-full bg-blue-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">i</span>
        <span>Ushbu hujjat elektron shaklda yaratildi.<br />{dateLabel} {timeLabel}{clinicInfo?.name ? `, ${clinicInfo.name}` : ''}</span>
      </div>
    </div>
  );
}

function ReceiptPaper({
  t,
  clinicInfo,
  patientName,
  dateLabel,
  timeLabel,
  receiptNo,
  rows,
  treatmentName,
  servicesTotal,
  discountAmount,
  discountPercent,
  advanceTotal,
  dueTotal,
  doctorName,
  isInstallment,
  installmentMonths,
  installmentStartDate,
  installmentDay,
}) {
  return (
    <div id="new-patient-receipt" className="bg-white invoice-paper">
      <div className="px-4 py-4 sm:px-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100">
        <div className="flex items-start gap-3 min-w-0">
          <InvoiceBrandMark logo={clinicInfo?.logo} className="w-12 h-9 mt-0.5" />
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight leading-normal wrap-words">
              {clinicInfo?.name || 'EvroDent'}
            </h1>
            <p className="text-[11px] text-slate-500 font-medium leading-relaxed wrap-words mt-0.5">{clinicInfo?.description || t('clinic.description')}</p>
            <p className="text-[10px] text-slate-400 mt-1 leading-relaxed wrap-words">
              Tel: {clinicInfo?.phone || '+998 71 123 45 67'} | {clinicInfo?.address || t('clinic.address')}
            </p>
          </div>
        </div>
        <div className="text-left sm:text-right shrink-0">
          <h3 className="text-[11px] sm:text-xs font-bold text-slate-800 uppercase tracking-widest leading-normal">{t('patients.wizard.invoice')}</h3>
          <p className="text-[11px] text-slate-500 font-medium leading-normal mt-0.5">{t('common.date')}: {dateLabel}</p>
          <p className="text-[11px] text-slate-400 font-medium leading-normal">№ {receiptNo}</p>
        </div>
      </div>

      <div className="px-4 py-4 sm:px-5 border-b border-slate-100">
        <p className="text-[10px] font-bold text-blue-500 uppercase tracking-wider mb-2.5 leading-normal">{t('implants.form.patientInfo')}</p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3.5">
          <div className="min-w-0">
            <p className="text-[10px] text-slate-400 font-semibold uppercase leading-normal">{t('patients.fullName')}</p>
            <p className="text-[13px] font-bold text-slate-800 wrap-words leading-normal mt-0.5" data-testid="invoice-patient-name">{patientName}</p>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] text-slate-400 font-semibold uppercase leading-normal">
              {t('patients.appointmentDate') && t('patients.appointmentDate') !== 'patients.appointmentDate' ? t('patients.appointmentDate') : t('appointments.date')}
            </p>
            <p className="text-[13px] font-bold text-slate-800 leading-normal wrap-words mt-0.5">{dateLabel} {timeLabel}</p>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] text-slate-400 font-semibold uppercase leading-normal">{t('implants.doctor')}</p>
            <p className="text-[13px] font-bold text-slate-800 wrap-words leading-normal mt-0.5" data-testid="invoice-doctor">{doctorName || '—'}</p>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] text-slate-400 font-semibold uppercase leading-normal">
              {t('patients.treatmentType') && t('patients.treatmentType') !== 'patients.treatmentType' ? t('patients.treatmentType') : t('patients.wizard.treatmentPlan')}
            </p>
            <p className="text-[13px] font-bold text-slate-800 wrap-words leading-normal mt-0.5" data-testid="invoice-treatment-type">{treatmentName}</p>
          </div>
        </div>
      </div>

      <div className="px-4 py-4 sm:px-5 bg-slate-50/70">
        <p className="text-[10px] font-bold text-blue-500 uppercase tracking-wider mb-2.5 leading-normal">{t('patients.wizard.treatmentList')}</p>
        <div className="hidden sm:grid grid-cols-12 gap-2 mb-1 pb-1 border-b border-slate-200">
          <div className="col-span-8 text-[10px] font-bold text-slate-400 uppercase leading-normal">{t('patients.wizard.treatmentName')}</div>
          <div className="col-span-4 text-[10px] font-bold text-slate-400 uppercase text-right leading-normal">{t('common.total')}</div>
        </div>
        <div className="space-y-1.5 sm:space-y-0">
          {rows.map((row) => (
            <div key={row.key} className="bg-white sm:bg-transparent rounded-lg sm:rounded-none px-2.5 py-2.5 border border-slate-100 sm:border-0 sm:border-b sm:border-dashed sm:border-slate-200 sm:px-0 sm:py-2 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-2 items-start">
              <div className="sm:col-span-8 min-w-0">
                <p className="text-[13px] font-semibold text-slate-800 leading-normal wrap-words">{row.name}</p>
                {row.tooth && (
                  <span className="inline-block mt-1 px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded text-[9px] font-bold uppercase leading-normal">{row.tooth}</span>
                )}
              </div>
              <div className="sm:col-span-4 text-left sm:text-right">
                <p className="text-[13px] font-black text-slate-900 tabular-nums leading-normal whitespace-nowrap">
                  {formatCurrency(row.price || 0)}
                </p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-col items-stretch sm:items-end gap-1.5 pt-1">
          <div className="flex items-center justify-between w-full sm:w-64 gap-3">
            <span className="text-[12px] text-slate-500 font-medium leading-normal">{t('patients.wizard.services')}:</span>
            <span className="text-[13px] font-bold text-slate-800 tabular-nums leading-normal whitespace-nowrap">{formatCurrency(servicesTotal || 0)}</span>
          </div>
          {discountAmount > 0 && (
            <div className="flex items-center justify-between w-full sm:w-64 gap-3">
              <span className="text-[12px] text-rose-500 font-bold leading-normal">
                {discountPercent > 0 ? `${t('patients.wizard.discount')} (${discountPercent}%):` : `${t('patients.wizard.discount')}:`}
              </span>
              <span className="text-[13px] font-black text-rose-500 tabular-nums leading-normal whitespace-nowrap">- {formatCurrency(discountAmount)}</span>
            </div>
          )}
          {advanceTotal > 0 && (
            <div className="flex items-center justify-between w-full sm:w-64 border-b border-dashed border-slate-200 pb-1.5 gap-3">
              <span className="text-[12px] text-emerald-600 font-bold leading-normal">{t('patients.wizard.downPayment')}:</span>
              <span className="text-[13px] font-black text-emerald-600 tabular-nums leading-normal">- {formatCurrency(advanceTotal)}</span>
            </div>
          )}
        </div>
      </div>

      <div className="px-4 py-4 sm:px-5 border-t border-slate-100">
        <div className="receipt-total-bar bg-slate-900 rounded-xl px-3 py-3.5 sm:px-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-normal">{t('patients.wizard.totalDebt')}</p>
            <p className="text-[11px] text-yellow-400 font-semibold leading-normal mt-0.5">{t('patients.wizard.paymentPending')}</p>
          </div>
          <div className="text-right shrink-0">
            {discountAmount > 0 && (
              <p className="text-[11px] text-slate-400 line-through font-medium tabular-nums leading-normal whitespace-nowrap">{formatCurrency(servicesTotal || 0)}</p>
            )}
            <p className="text-xl font-black text-white tabular-nums leading-normal whitespace-nowrap">
              {formatCurrency(dueTotal || 0)}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-6 mt-6 pb-1">
          <div className="flex flex-col items-center">
            <div className="w-full border-b border-slate-300 mb-1.5 h-7" />
            <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest text-center leading-normal">{t('patients.wizard.doctorSignature')}</p>
          </div>
          <div className="flex flex-col items-center">
            <div className="w-full border-b border-slate-300 mb-1.5 h-7" />
            <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest text-center leading-normal">{t('patients.wizard.patientSignature')}</p>
          </div>
        </div>
      </div>

      {isInstallment && (
        <div className="page-break px-4 py-4 sm:px-5 bg-white border-t border-slate-100">
          <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-100">
            <div className="min-w-0">
              <h4 className="text-[11px] font-black text-slate-800 uppercase tracking-widest leading-normal">{t('patients.wizard.paymentSchedule')}</h4>
              <p className="text-[10px] text-slate-500 font-bold uppercase wrap-words leading-normal">{patientName}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[9px] font-black text-slate-400 uppercase leading-normal">№ {receiptNo}</p>
              <p className="text-[10px] font-bold text-slate-800 leading-normal">{dateLabel}</p>
            </div>
          </div>
          <div className="border border-blue-100 rounded-xl overflow-hidden">
            <div className="bg-blue-600 px-3 py-2">
              <span className="text-[10px] font-black text-white uppercase tracking-widest leading-normal">{t('patients.wizard.installmentSchedule')}</span>
            </div>
            <div className="bg-blue-50/50 px-3 py-2.5 border-b border-blue-100 grid grid-cols-3 gap-2">
              <div>
                <p className="text-[9px] font-black text-blue-400 uppercase tracking-widest leading-normal">{t('common.total')}</p>
                <p className="text-[12px] font-black text-slate-800 tabular-nums leading-normal">{formatCurrency(Math.max(0, servicesTotal - discountAmount))}</p>
              </div>
              <div>
                <p className="text-[9px] font-black text-blue-400 uppercase tracking-widest leading-normal">{t('patients.wizard.downPayment')}</p>
                <p className="text-[12px] font-black text-emerald-600 tabular-nums leading-normal">{formatCurrency(advanceTotal || 0)}</p>
              </div>
              <div>
                <p className="text-[9px] font-black text-blue-400 uppercase tracking-widest leading-normal">{t('patients.wizard.remainingDebt')}</p>
                <p className="text-[12px] font-black text-rose-600 tabular-nums leading-normal">{formatCurrency(dueTotal || 0)}</p>
              </div>
            </div>
            <table className="w-full text-left">
              <thead>
                <tr className="bg-blue-50/50 border-b border-blue-100">
                  <th className="px-3 py-1.5 text-[10px] font-bold text-blue-600 uppercase">{t('patients.wizard.stage')}</th>
                  <th className="px-3 py-1.5 text-[10px] font-bold text-blue-600 uppercase">{t('patients.wizard.date')}</th>
                  <th className="px-3 py-1.5 text-[10px] font-bold text-blue-600 uppercase text-right">{t('patients.wizard.amount')}</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const totalToPay = Math.max(0, servicesTotal - advanceTotal - discountAmount);
                  const standardMonthly = Math.floor(totalToPay / installmentMonths);
                  const remainder = totalToPay - (standardMonthly * installmentMonths);
                  return Array.from({ length: installmentMonths }).map((_, i) => {
                    const d = new Date(installmentStartDate);
                    d.setMonth(d.getMonth() + i);
                    const lastDayOfMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
                    d.setDate(Math.min(installmentDay || 15, lastDayOfMonth));
                    const monthly = (i === installmentMonths - 1) ? standardMonthly + remainder : standardMonthly;
                    return (
                      <tr key={i} className="border-b border-slate-50 last:border-0">
                        <td className="px-3 py-2 text-[11px] font-black text-slate-700">{t('patients.wizard.monthlyPayment', { month: i + 1 })}</td>
                        <td className="px-3 py-2 text-[11px] text-slate-500 font-medium">{d.getDate()}-{monthName(d, t)}, {d.getFullYear()}</td>
                        <td className="px-3 py-2 text-[11px] font-black text-slate-900 text-right tabular-nums">{formatCurrency(monthly)}</td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
            <div className="bg-slate-50 px-3 py-2 border-t border-slate-100">
              <p className="text-[10px] text-slate-400 font-bold leading-normal">{t('patients.wizard.paymentWarning')}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-6 mt-6">
            <div className="flex flex-col items-center">
              <div className="w-full border-b border-slate-300 mb-1.5 h-7" />
              <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest text-center leading-normal">{t('patients.wizard.doctorSignature')}</p>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-full border-b border-slate-300 mb-1.5 h-7" />
              <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest text-center leading-normal">{t('patients.wizard.patientSignature')}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function NewPatientReceiptOverlay({
  open,
  onClose,
  onDownload,
  t,
  mobile = false,
  ...paperProps
}) {
  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open, onClose]);

  useBackClose(!!open, onClose);
  const overlayRef = useRef(null);
  // The wizard is a Radix modal: without this the paper could not be scrolled.
  useEscapeDialogScrollLock(overlayRef, !!open);
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={overlayRef}
      className="new-patient-receipt-overlay"
      data-testid="new-patient-receipt-overlay"
      data-new-patient-receipt="overlay-v1"
      role="dialog"
      aria-modal="true"
      aria-label={t('patients.wizard.invoice')}
      style={{ pointerEvents: 'auto', zIndex: 400 }}
      onClick={onClose}
    >
      <div
        className="new-patient-receipt-sheet"
        style={{ pointerEvents: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="new-patient-receipt-toolbar no-print" style={{ pointerEvents: 'auto', zIndex: 30 }}>
          <button type="button" data-testid="new-patient-receipt-close" style={{ pointerEvents: 'auto' }} onClick={onClose}>
            <X className="w-3.5 h-3.5" />
            {t('common.close')}
          </button>
          <button type="button" className="is-save" data-testid="new-patient-receipt-download" style={{ pointerEvents: 'auto' }} onClick={onDownload}>
            <Download className="w-3.5 h-3.5" />
            {t('common.save')}
          </button>
          <button type="button" className="is-print" data-testid="new-patient-receipt-print" style={{ pointerEvents: 'auto' }} onClick={() => printNewPatientReceipt()}>
            <Printer className="w-3.5 h-3.5" />
            {t('common.print')}
          </button>
        </div>
        {mobile && !paperProps.isInstallment ? <ReceiptPaperMobile t={t} {...paperProps} /> : <ReceiptPaper t={t} {...paperProps} />}
      </div>
    </div>,
    document.body
  );
}
