import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useFeature } from '@/hooks/useFeature';
import { useTranslation } from '@/i18n/LanguageContext';
import { executeConfirmedBackfill, loadPlansForBackfill } from '@/lib/implantPlan';
import {
  backfillSkipLabel,
  backfillErrorText,
  implantBackfillVisible,
  previewImplantBackfill,
} from '@/lib/implantBackfill';
import { rememberImplantDismissed } from '@/lib/implantPlanDismiss';
import { formatCurrency } from '@/lib/utils';

function buttonLabel(t, count) {
  const n = count == null ? '' : ` (${count})`;
  return `${t('remaining.implants.backfill.button')}${n}`;
}

export default function ImplantBackfillPanel({ user, implants, patients, ready = true, onChanged }) {
  const enabled = useFeature('implants');
  if (!implantBackfillVisible(user, enabled)) return null;
  return (
    <ImplantBackfillInner
      user={user}
      implants={implants}
      patients={patients}
      ready={ready}
      onChanged={onChanged}
    />
  );
}

function ImplantBackfillInner({ user, implants, patients, ready, onChanged }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState({});
  const [dismissedIds, setDismissedIds] = useState(() => new Set());

  const reload = useCallback(async () => {
    if (!ready) return;
    setLoading(true);
    const loaded = await loadPlansForBackfill();
    if (!loaded.ok) {
      setPreview(null);
      setError(loaded.error);
      setSelected(new Set());
      setLoading(false);
      return;
    }
    const next = previewImplantBackfill(implants, { plans: loaded.plans, patients });
    setPreview(next);
    setError(next.ok ? null : next.error);
    setSelected(new Set((next.rows || []).map((row) => row.implantId)));
    setLoading(false);
  }, [implants, patients, ready]);

  useEffect(() => { reload(); }, [reload]);

  const rows = (preview?.rows || []).filter((row) => !dismissedIds.has(row.implantId));
  const review = (preview?.review || []).filter((row) => !dismissedIds.has(row.implantId));
  const skipped = preview?.skipped || [];
  const ticked = useMemo(
    () => rows.filter((row) => selected.has(row.implantId)),
    [rows, selected],
  );
  const tickedAmount = ticked.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const tickedDebt = ticked.reduce((sum, row) => sum + (Number(row.debtChange) || 0), 0);

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const confirm = async () => {
    if (!ticked.length || running || error) return;
    setRunning(true);
    setResults({});
    const result = await executeConfirmedBackfill({
      actor: user,
      implants,
      patients,
      selectedIds: ticked.map((row) => row.implantId),
      onRow: (entry) => setResults((prev) => ({ ...prev, [entry.implantId]: entry })),
    });
    setRunning(false);
    if (!result.ok) {
      setError(result.error);
      toast.error(backfillErrorText(result.error));
      return;
    }
    const failed = (result.results || []).filter((row) => !row.ok).length;
    if (failed) toast.error(t('remaining.implants.backfill.failedRows', { count: failed }));
    else toast.success(t('remaining.implants.backfill.saved'));
    if (onChanged) await onChanged();
    await reload();
  };

  const dismiss = async (row) => {
    const implant = (implants || []).find((item) => String(item.id) === String(row.implantId));
    setDismissedIds((prev) => new Set(prev).add(row.implantId));
    const ok = await rememberImplantDismissed(implant || row.implantId, user?.name || user?.full_name || 'owner');
    if (!ok) toast.message(t('remaining.implants.backfill.dismissLocal'));
    setSelected((prev) => {
      const next = new Set(prev);
      next.delete(row.implantId);
      return next;
    });
    await reload();
  };

  const countLabel = error ? null : (loading && !preview ? null : rows.length);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-testid="implant-backfill-open"
        onClick={() => setOpen(true)}
        className="h-9 max-w-full gap-1.5 rounded-xl border-amber-200 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100"
      >
        <Link2 className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{buttonLabel(t, countLabel)}</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          data-testid="implant-backfill-dialog"
          className="flex max-h-[90vh] w-[calc(100vw-1rem)] max-w-3xl flex-col gap-0 overflow-hidden rounded-2xl p-0"
        >
          <DialogHeader className="border-b border-slate-100 px-4 py-3 sm:px-5">
            <DialogTitle className="text-base font-black text-slate-900">
              {buttonLabel(t, error ? null : rows.length)}
            </DialogTitle>
            <p className="text-xs font-medium text-slate-500">
              {t('remaining.implants.backfill.hint')}
            </p>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 sm:px-5">
            {loading && <p className="text-sm font-semibold text-slate-500">{t('remaining.implants.backfill.checking')}</p>}
            {error && (
              <p data-testid="implant-backfill-error" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
                {backfillErrorText(error)}
              </p>
            )}
            {!loading && !error && rows.length === 0 && review.length === 0 && (
              <p className="text-sm font-semibold text-slate-500">{t('remaining.implants.backfill.noneLeft')}</p>
            )}
            {review.length > 0 && (
              <div data-testid="implant-backfill-review" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                <p className="text-xs font-bold text-amber-900">{t('remaining.implants.backfill.needsReview', { count: review.length })}</p>
                <p className="text-[11px] font-medium text-amber-800">
                  {t('remaining.implants.backfill.reviewHint')}
                </p>
                {review.map((row) => (
                  <div key={row.implantId} className="rounded-lg border border-amber-200 bg-white px-3 py-2">
                    <span className="block text-sm font-bold text-slate-900">{row.patientName || t('remaining.implants.patientFallback')}</span>
                    <span className="block text-xs text-slate-500">{t('remaining.implants.backfill.tooth')}: {row.teeth || '—'} · {backfillSkipLabel('needs_review')}</span>
                    <span className="mt-0.5 block text-xs font-semibold text-slate-700 whitespace-normal">{t('remaining.implants.backfill.amount')} {formatCurrency(row.amount)}</span>
                  </div>
                ))}
              </div>
            )}
            {rows.map((row) => {
              const result = results[row.implantId];
              return (
                <div
                  key={row.implantId}
                  data-testid="implant-backfill-row"
                  className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                >
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 shrink-0"
                    checked={selected.has(row.implantId)}
                    disabled={running}
                    aria-label={row.patientName || 'Implant'}
                    onChange={() => toggle(row.implantId)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-slate-900">{row.patientName || t('remaining.implants.patientFallback')}</span>
                    <span className="block text-xs text-slate-500">
                      {t('remaining.implants.backfill.tooth')}: {row.teeth || '—'} · {row.action === 'extend' ? t('remaining.implants.backfill.extendPlan', { name: row.planName }) : t('remaining.implants.backfill.newPlan', { name: row.planName })}
                    </span>
                    <span className="mt-0.5 flex flex-wrap gap-x-2 text-xs font-semibold text-slate-700">
                      <span className="whitespace-nowrap">{t('remaining.implants.backfill.amount')} {formatCurrency(row.amount)}</span>
                      <span className="whitespace-nowrap">{t('remaining.implants.backfill.debt')} {row.debtChange >= 0 ? '+' : ''}{formatCurrency(row.debtChange)}</span>
                    </span>
                    {result && (
                      <span className={`mt-1 block text-xs font-bold ${result.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {result.ok ? t('remaining.implants.backfill.wrote', { action: result.action }) : t('remaining.implants.backfill.rowError', { error: result.error })}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    disabled={running}
                    onClick={(event) => {
                      event.preventDefault();
                      dismiss(row);
                    }}
                    className="shrink-0 text-[11px] font-bold text-slate-400 underline-offset-2 hover:text-slate-700 hover:underline"
                  >
                    {t('remaining.implants.backfill.skipRow')}
                  </button>
                </div>
              );
            })}

            {skipped.length > 0 && (
              <details className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <summary className="cursor-pointer text-xs font-bold text-slate-600">
                  {t('remaining.implants.backfill.skipped', { count: skipped.length })}
                </summary>
                <ul className="mt-2 space-y-1">
                  {skipped.map((row) => (
                    <li key={`${row.reason}-${row.implantId}`} className="text-xs text-slate-500">
                      <span className="font-semibold text-slate-700">{row.patientName || t('remaining.implants.patientFallback')}</span>
                      {row.teeth ? ` · ${row.teeth}` : ''} · {backfillSkipLabel(row.reason)}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>

          <div className="flex flex-col gap-2 border-t border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p data-testid="implant-backfill-total" className="flex flex-wrap items-baseline gap-x-2 text-sm font-black text-slate-900">
              <span className="whitespace-nowrap">{t('remaining.implants.backfill.total')} {formatCurrency(tickedAmount)}</span>
              <span className="whitespace-nowrap text-xs font-semibold text-slate-500">{t('remaining.implants.backfill.debt')} {tickedDebt >= 0 ? '+' : ''}{formatCurrency(tickedDebt)}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="h-9 rounded-xl" onClick={() => setOpen(false)} disabled={running}>
                {t('common.close')}
              </Button>
              <Button
                type="button"
                variant="outline"
                data-testid="implant-backfill-cancel"
                className="h-9 rounded-xl"
                onClick={() => setOpen(false)}
                disabled={running}
              >
                {t('common.cancel')}
              </Button>
              <Button
                type="button"
                data-testid="implant-backfill-confirm"
                className="h-9 rounded-xl bg-slate-900 text-white hover:bg-slate-800"
                disabled={running || !!error || ticked.length === 0}
                onClick={confirm}
              >
                {running ? t('remaining.implants.backfill.writing') : t('remaining.implants.backfill.confirm', { count: ticked.length })}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
