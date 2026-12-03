import { useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { useTranslation } from '@/i18n/LanguageContext';
import { leadWebhookUrl } from '@/lib/leadWebhook';

/**
 * Make.com settings. Shows the server webhook and the clinic webhook key.
 * The database REST URL and the Supabase anon key are never rendered.
 */
export default function LeadWebhookCard() {
  const { t } = useTranslation();
  const [secret, setSecret] = useState('');
  const [clinicId, setClinicId] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const clinic = await base44.clinic.getCurrentClinic();
        if (cancelled || !clinic) return;
        setClinicId(clinic.id || '');
        setSecret(clinic.api_key || '');
      } catch {
        /* the card stays empty rather than falling back to a database key */
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const url = leadWebhookUrl(typeof window !== 'undefined' ? window.location.origin : '');
  const rows = [
    { label: t('marketing.webhookUrl'), value: url, id: 'url' },
    { label: t('marketing.apiKey'), value: secret, id: 'key', mask: true },
    { label: t('marketing.clinicId'), value: clinicId, id: 'clinic' },
  ];

  const copy = (value, label) => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    toast.success(`${label} nusxalandi!`);
  };

  return (
    <div className="space-y-3">
      {rows.map((item) => (
        <div key={item.id}>
          <div className="flex justify-between items-center mb-1">
            <span className="text-[10px] font-black uppercase text-slate-500">{item.label}</span>
            <button
              type="button"
              onClick={() => copy(item.value, item.label)}
              className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1"
            >
              <Copy className="w-3 h-3" /> Nusxa
            </button>
          </div>
          <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-xl overflow-hidden font-mono text-xs text-slate-700">
            {item.value
              ? (item.mask ? `${item.value.slice(0, 12)}…` : item.value)
              : '…'}
          </div>
        </div>
      ))}
      <p className="text-[10px] font-semibold text-slate-500 leading-relaxed">
        So&apos;rov <span className="font-mono">POST</span> manzilga boradi. Sarlavha:{' '}
        <span className="font-mono">x-api-key</span>. Bu kalit ma&apos;lumotlar bazasi kaliti emas.
      </p>
    </div>
  );
}
