import { useMemo } from 'react';
import { Bell, ChevronLeft, Menu } from 'lucide-react';
import MobileMarketing from '@/pages/MobileMarketing';
import Marketing from '@/pages/Marketing';

/** Mock inbox only. Nothing here is written to the database. */
const LEADS = [
  { id: 'lead-e2e', name: 'TEST E2E 0812 LID', phone: '+998901112233', source: 'TELEGRAM', created_date: '2026-12-08T09:00:00+05:00', status: 'new' },
  { id: 'lead-doc', name: 'TEST DOCADDED PATSIENT', phone: '+998907770011', source: 'TELEGRAM', created_date: '2026-12-08T10:20:00+05:00', status: 'new' },
  { id: 'lead-rah', name: 'RAHIMOVA NODIRA', phone: '+998909998877', source: 'INSTAGRAM', created_date: '2026-12-07T14:00:00+05:00', status: 'new' },
  { id: 'lead-asr', name: 'ASROR ISKANDROV', phone: '+998935551122', source: 'Instagram', created_date: '2026-12-06T11:00:00+05:00', status: 'contacted' },
  { id: 'lead-fb', name: 'Karimova Malika', phone: '+998901234567', source: 'Facebook Ads', created_date: '2026-12-05T08:30:00+05:00', status: 'new' },
  { id: 'lead-web', name: 'Toshpulatov Jamshid', phone: '+998971112233', source: 'Website', created_date: '2026-12-04T16:00:00+05:00', status: 'new' },
  { id: 'lead-call', name: 'Saidova Zulfiya', phone: '+998944445566', source: 'Call', created_date: '2026-12-03T09:00:00+05:00', status: 'new', form_data: { yosh: '36' } },
];

function Shell({ children }) {
  return (
    <div className="min-h-[100dvh] bg-[#F8FAFC]">
      <header className="fixed inset-x-0 top-0 z-40 border-b border-slate-200/70 bg-white">
        <div className="flex h-[54px] items-center justify-between gap-2 px-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex h-9 items-center gap-0.5 rounded-xl border border-slate-200 bg-white px-2 text-[13px] font-semibold text-slate-700">
              <ChevronLeft className="h-4 w-4" /> Orqaga
            </span>
            <span className="truncate text-[13px] font-black text-slate-900">EvroDent</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-[12px] font-bold text-slate-600">UZ</span>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600"><Bell className="h-4 w-4" /></span>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white"><Menu className="h-4 w-4" /></span>
          </div>
        </div>
      </header>
      <main className="px-3 pb-[54px] pt-[54px]">{children}</main>
    </div>
  );
}

/** DEV-only. Renders marketing with mock leads so a preview never writes to the database. */
export default function MarketingPreview() {
  const wide = useMemo(() => new URLSearchParams(window.location.search).get('wide') === '1', []);
  const tab = useMemo(() => new URLSearchParams(window.location.search).get('tab') || 'leads', []);

  if (wide) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] px-5 py-3">
        <Marketing previewLeads={LEADS} />
      </div>
    );
  }

  return (
    <Shell>
      <MobileMarketing previewLeads={LEADS} previewSegment={tab} />
    </Shell>
  );
}
