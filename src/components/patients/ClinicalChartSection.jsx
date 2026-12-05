import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { useTranslation } from '@/i18n/LanguageContext';
import {
  buildNotesWithClinical,
  createClinicalEntry,
  parseClinicalChart,
  parseConsent,
} from '@/utils/clinicalChart';

export default function ClinicalChartSection({ patient, selectedTooth = null, onUpdated }) {
  const { t } = useTranslation();
  const [entries, setEntries] = useState(() => parseClinicalChart(patient?.notes).entries);
  const [diagnosis, setDiagnosis] = useState('');
  const [prescription, setPrescription] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEntries(parseClinicalChart(patient?.notes).entries);
  }, [patient?.id, patient?.notes]);

  const save = async () => {
    const diagnosisText = diagnosis.trim();
    const prescriptionText = prescription.trim();
    if (!diagnosisText && !prescriptionText) {
      toast.error(t('clinical.needText', 'Tashxis yoki retsept yozing'));
      return;
    }
    if (!patient?.id) return;
    setSaving(true);
    try {
      const entry = createClinicalEntry({
        diagnosis: diagnosisText,
        prescription: prescriptionText,
        procedure: prescriptionText,
        tooth: selectedTooth || null,
      });
      const next = { entries: [entry, ...entries].slice(0, 50) };
      const notes = buildNotesWithClinical(patient.notes, next, parseConsent(patient.notes));
      const updated = await base44.entities.Patient.update(patient.id, { notes });
      setEntries(next.entries);
      setDiagnosis('');
      setPrescription('');
      onUpdated?.(updated || { ...patient, notes });
      toast.success(t('clinical.saved', 'Tashxis va retsept saqlandi'));
    } catch (error) {
      console.error(error);
      toast.error(t('clinical.saveError', 'Saqlashda xatolik'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" data-testid="clinical-chart">
      <div>
        <h3 className="text-sm font-black text-slate-900">{t('clinical.title', 'Tashxis va retsept')}</h3>
        <p className="text-xs font-medium text-slate-500">{t('clinical.hint', 'Yozuv bemor kartasida saqlanadi va qayta ochilganda ko‘rinadi.')}</p>
      </div>
      <label className="block space-y-1">
        <span className="text-[10px] font-black uppercase tracking-wide text-slate-500">{t('clinical.diagnosis', 'Tashxis')}</span>
        <textarea
          value={diagnosis}
          onChange={(event) => setDiagnosis(event.target.value)}
          rows={2}
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
      </label>
      <label className="block space-y-1">
        <span className="text-[10px] font-black uppercase tracking-wide text-slate-500">{t('clinical.prescription', 'Retsept')}</span>
        <textarea
          value={prescription}
          onChange={(event) => setPrescription(event.target.value)}
          rows={2}
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
      </label>
      <button
        type="button"
        onClick={save}
        disabled={saving}
        className="inline-flex h-9 items-center gap-2 rounded-xl bg-teal-600 px-3 text-xs font-black text-white disabled:opacity-60"
      >
        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        {t('clinical.save', 'Saqlash')}
      </button>
      {entries.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-sm text-slate-500">{t('clinical.empty', 'Hali tashxis yoki retsept yo‘q')}</p>
      ) : (
        <ul className="space-y-2">
          {entries.map((entry) => (
            <li key={entry.id} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
              <p className="text-[11px] font-bold text-slate-400">
                {entry.tooth ? `#${entry.tooth} · ` : ''}{String(entry.created_at || '').slice(0, 10)}
              </p>
              {entry.diagnosis ? <p className="text-sm font-bold text-slate-900">{entry.diagnosis}</p> : null}
              {entry.prescription ? <p className="text-sm text-slate-700">{entry.prescription}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
