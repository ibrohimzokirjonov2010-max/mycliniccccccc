import { createPortal } from 'react-dom';
import { formatCurrency } from '@/lib/utils';
import { useBackClose } from '@/hooks/useBackClose';
import { useTranslation } from '@/i18n/LanguageContext';

export default function TreatmentDeleteDialog({ row, busy, onCancel, onConfirm }) {
  const { t } = useTranslation();
  useBackClose(!!row, () => { if (!busy && onCancel) onCancel(); });
  if (!row) return null;
  const paid = Number(row.paidAmount) > 0;
  const dialog = (
    <div className="app-overlay-fill fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" data-testid="treatment-delete-dialog" data-app-overlay="">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <h3 className="text-base font-black text-slate-900">{t('patients.treatmentDelete.title')}</h3>
        <p className="mt-2 text-sm font-semibold text-slate-700">
          {row.serviceName} · #{row.toothNumber || '—'} · {formatCurrency(row.price)}
        </p>
        {paid ? (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
            {t('patients.treatmentDelete.paidWarning', { amount: formatCurrency(row.paidAmount) })}
          </p>
        ) : (
          <p className="mt-3 text-sm text-slate-600">
            {t('patients.treatmentDelete.unpaidWarning', { amount: formatCurrency(row.price) })}
          </p>
        )}
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onCancel} disabled={busy} className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-bold text-slate-700">
            {t('patients.treatmentDelete.cancel')}
          </button>
          <button
            type="button"
            data-testid="treatment-delete-confirm"
            onClick={onConfirm}
            disabled={busy}
            className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-black text-white disabled:opacity-60"
          >
            {busy ? t('patients.treatmentDelete.deleting') : (paid ? t('patients.treatmentDelete.deleteWithWarning') : t('common.delete'))}
          </button>
        </div>
      </div>
    </div>
  );
  if (typeof document === 'undefined') return dialog;
  return createPortal(dialog, document.body);
}
