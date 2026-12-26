import { useEffect, useState } from 'react';
import { FileSignature } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/api/supabaseClient';
import { useAuth } from '@/lib/AuthContext';
import { useTranslation } from '@/i18n/LanguageContext';
import {
  consentEntryFrom,
  isMissingRelationError,
  mergeConsentHistory,
  persistSignedConsent,
  visibleConsentHistory,
} from '@/lib/patientConsent';
import { displayConsentTitle, parseConsent, toIsoDate } from '@/utils/clinicalChart';
import ConsentForm from './ConsentForm';
import { consentDoctorName } from '@/lib/consentDoctor';

function clinicId() {
  return localStorage.getItem('current_clinic_id') || localStorage.getItem('clinic_id') || '';
}

function rowToEntry(row) {
  return consentEntryFrom({
    id: row.client_id || String(row.id),
    template_id: row.template_id,
    template_title: row.template_title,
    text: row.body,
    note: row.note,
    date: row.signed_on,
    date_display: row.signed_on ? String(row.signed_on).split('-').reverse().join('.') : '',
    patient_signature: row.patient_signature,
    doctor_signature: row.doctor_signature,
    doctor_name: row.doctor_name,
    created_at: row.created_at,
  }, { id: row.client_id || String(row.id), created_at: row.created_at, doctor_name: row.doctor_name });
}

export default function PatientConsentPanel({ patient, onUpdated }) {
  const { t, language } = useTranslation();
  const { user } = useAuth();
  const [consent, setConsent] = useState(() => parseConsent(patient?.notes));
  const [saving, setSaving] = useState(false);
  const [viewingId, setViewingId] = useState('');
  const [doctors, setDoctors] = useState([]);
  const doctorName = consentDoctorName({ patient, user, doctors });

  useEffect(() => {
    let cancelled = false;
    base44.entities.User.list('name', 50).then((rows) => {
      if (!cancelled) setDoctors(rows || []);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const fromNotes = parseConsent(patient?.notes);
    setConsent(fromNotes);
    (async () => {
      if (!patient?.id) return;
      const { data, error } = await supabase
        .from('patient_consents')
        .select('id,client_id,template_id,template_title,body,note,signed_on,patient_signature,doctor_signature,doctor_name,created_at')
        .eq('clinic_id', clinicId())
        .eq('patient_id', patient.id)
        .order('created_at', { ascending: false })
        .limit(20);
      if (cancelled || error) return;
      const history = mergeConsentHistory([fromNotes.history, (data || []).map(rowToEntry)]);
      setConsent((current) => ({ ...current, history }));
    })();
    return () => { cancelled = true; };
  }, [patient?.id, patient?.notes]);

  const history = visibleConsentHistory(consent);

  const save = async () => {
    const dateDisplay = consent.date_display || '';
    const iso = toIsoDate(dateDisplay);
    if (!iso) {
      toast.error(t('consent.needDate'));
      return;
    }
    if (!consent.patient_signature || !consent.doctor_signature) {
      toast.error(t('consent.needSignatures'));
      return;
    }
    setSaving(true);
    try {
      const result = await persistSignedConsent({
        patient,
        consent: { ...consent, date: iso, date_display: dateDisplay },
        doctorName,
        updatePatient: (id, patch) => base44.entities.Patient.update(id, patch, { silent: true }),
        insertRow: async (entry) => {
          const { error } = await supabase.from('patient_consents').insert({
            clinic_id: clinicId(),
            patient_id: patient.id,
            template_id: entry.template_id,
            template_title: entry.template_title,
            body: entry.text,
            note: entry.note || '',
            signed_on: entry.date,
            patient_signature: entry.patient_signature,
            doctor_signature: entry.doctor_signature,
            doctor_name: entry.doctor_name || '',
            client_id: entry.id,
          });
          if (error) throw error;
        },
      });
      if (result.tableError && !isMissingRelationError(result.tableError)) {
        console.warn('[consent] archive', result.tableError);
      }
      setConsent(result.consent);
      setViewingId('');
      onUpdated?.(result.patient);
      toast.success(result.missingTable || result.tableError
        ? t('consent.savedLocal')
        : t('consent.saved'));
    } catch (error) {
      console.error(error);
      toast.error(t('consent.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const openHistory = (entry) => {
    setViewingId(entry.id);
    setConsent((current) => ({
      ...current,
      ...entry,
      history: current.history,
    }));
  };

  const startNew = () => {
    setViewingId('');
    setConsent((current) => ({
      ...parseConsent(''),
      history: current.history,
      template_id: 'general',
    }));
  };

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" data-testid="patient-consent-tab">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <FileSignature className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-slate-900">{t('consent.title')}</h2>
            <p className="text-xs font-medium text-slate-500">{t('consent.subtitle')}</p>
          </div>
        </div>
        <button type="button" onClick={startNew} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-black text-slate-700">
          {t('consent.new')}
        </button>
      </div>

      {viewingId && (
        <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold text-slate-500">{t('consent.viewing')}</p>
      )}

      <ConsentForm
        patient={patient}
        consent={consent}
        onChange={setConsent}
        onSave={save}
        saving={saving}
        language={language}
        doctorName={doctorName}
      />

      <div className="space-y-2">
        <h3 className="text-xs font-black uppercase tracking-wide text-slate-500">{t('consent.history')}</h3>
        {history.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-sm text-slate-500">{t('consent.emptyHistory')}</p>
        ) : (
          <ul className="space-y-2">
            {history.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => openHistory(entry)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:bg-white"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-black text-slate-900">{displayConsentTitle(entry, language)}</span>
                    <span className="block text-[11px] font-medium text-slate-500">{entry.date_display || entry.created_at?.slice(0, 10)} · {entry.note || entry.doctor_name || '—'}</span>
                  </span>
                  {entry.patient_signature ? (
                    <img src={entry.patient_signature} alt="" className="h-8 w-16 rounded border border-slate-200 bg-white object-contain" />
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
