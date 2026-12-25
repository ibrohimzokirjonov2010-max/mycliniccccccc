import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { duplicateMatchKey, duplicatePatientLabel, uniquePatientMatches } from '@/lib/duplicatePatients';
import { useTranslation } from '@/i18n/LanguageContext';

let opener = null;

export function registerDuplicatePrompt(fn) {
  opener = fn;
  return () => {
    if (opener === fn) opener = null;
  };
}

/**
 * One dialog per match set. Cancel is remembered, so a click that falls through
 * onto the save button does not open the confirm again.
 */
export function askDuplicatePatients(rows) {
  const unique = uniquePatientMatches(rows);
  if (!unique.length) return Promise.resolve(true);
  if (!opener) return Promise.resolve(true);
  return opener(unique);
}

export default function DuplicatePatientPromptHost() {
  const { t } = useTranslation();
  const [prompt, setPrompt] = useState(null);
  const decision = useRef(new Map());
  const pending = useRef(null);
  const lockedUntil = useRef(0);

  useEffect(() => registerDuplicatePrompt((rows) => {
    const key = duplicateMatchKey(rows);
    if (Date.now() < lockedUntil.current) return Promise.resolve(false);
    if (decision.current.get(key) === false) return Promise.resolve(false);
    if (decision.current.get(key) === true) return Promise.resolve(true);
    if (pending.current?.key === key) return pending.current.promise;
    let resolvePromise = () => {};
    const promise = new Promise((resolve) => { resolvePromise = resolve; });
    pending.current = { key, promise };
    setPrompt({ rows, key, resolve: resolvePromise });
    return promise;
  }), []);

  const finish = (allow) => {
    const current = prompt;
    if (!current) return;
    decision.current.set(current.key, allow);
    if (!allow) lockedUntil.current = Date.now() + 700;
    pending.current = null;
    current.resolve(allow);
    setPrompt(null);
  };

  if (!prompt) return null;
  const rawLabel = duplicatePatientLabel(prompt.rows);
  // i18n-allow: stored clinical status
  const label = !rawLabel || rawLabel === 'mavjud kartochka' ? t('patients.duplicate.existingCard') : rawLabel;
  const dialog = (
    <div className="app-overlay-fill fixed inset-0 z-[110] flex items-end justify-center bg-slate-900/40 p-4 sm:items-center" role="presentation" data-app-overlay="">
      <div role="dialog" aria-modal="true" aria-labelledby="dup-patient-title" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <h2 id="dup-patient-title" className="text-base font-black text-slate-900">{t('patients.duplicate.title')}</h2>
        <p className="mt-2 text-sm font-medium leading-relaxed text-slate-600">
          {t('patients.duplicate.body', { label })}
        </p>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={() => finish(false)} className="min-h-11 flex-1 rounded-xl border border-slate-200 text-sm font-bold text-slate-700">
            {t('common.cancel')}
          </button>
          <button type="button" onClick={() => finish(true)} className="min-h-11 flex-1 rounded-xl bg-slate-900 text-sm font-bold text-white">
            {t('patients.duplicate.newCard')}
          </button>
        </div>
      </div>
    </div>
  );
  if (typeof document === 'undefined') return dialog;
  return createPortal(dialog, document.body);
}
