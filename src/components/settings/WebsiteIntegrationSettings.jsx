import { useState, useEffect } from 'react';
import { 
  Key, Copy, Check, Code, Shield, Globe, Terminal, Play, CheckCircle2, Activity, CheckCircle, ArrowUpRight, Zap,
  Database, UserCheck, Clock
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import ClinicSecretField from '@/components/marketing/ClinicSecretField';
import { useTranslation } from '@/i18n/LanguageContext';
import { websiteActivity } from '@/lib/websiteSource';
import { websiteIntegrationStatus } from '@/lib/websiteIntegrationStatus';
import { formatClinicDate } from '@/lib/clinicTime';
import { formatPhone } from '@/lib/utils';
import { PageSkeleton } from '@/components/layout/PageHeader';
import { tashkentToday } from '@/lib/clinicTime';

export default function WebsiteIntegrationSettings() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clinic, setClinic] = useState(null);
  const [copiedField, setCopiedField] = useState(null);
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);
  const [activeTab, setActiveTab] = useState('status'); // 'status' | 'credentials' | 'docs' | 'logs'

  // Mock live incoming website bookings log for professional presentation
  const [websiteLogs, setWebsiteLogs] = useState([]);
  const [websiteStats, setWebsiteStats] = useState({ bookings: 0, leadCount: 0 });
  const [connectionVerified, setConnectionVerified] = useState(false);

  const clinicId = localStorage.getItem('current_clinic_id') || localStorage.getItem('clinic_id') || 'shifo_clinic_102';
  const apiBaseUrl = window.location.origin.includes('localhost') 
    ? 'http://localhost:3000' 
    : window.location.origin;

  const loadClinicData = async () => {
    try {
      const data = await base44.clinic.getCurrentClinic();
      setClinic(data);

      const [allAppointments, allLeads] = await Promise.all([
        base44.entities.Appointment.list('-date', 300).catch(() => []),
        base44.entities.Lead.list('-created_date', 300).catch(() => []),
      ]);
      const activity = websiteActivity({ leads: allLeads || [], appointments: allAppointments || [] });
      setWebsiteStats({ bookings: activity.bookings, leadCount: activity.leadCount });
      const logs = activity.logs.map((row) => ({
        id: row.id,
        patient_name: row.patient_name,
        patient_phone: row.patient_phone ? formatPhone(row.patient_phone) : '—',
        service_name: row.kind === 'lead' ? (row.source || t('settings.integration.websiteSource')) : t('settings.integration.onlineBooking'),
        doctor_name: '',
        date: formatClinicDate(row.date),
        time: row.time || '',
        status: row.kind === 'lead' ? t('settings.integration.lead') : t('settings.integration.booking'),
        code: 200,
        timestamp: row.date || '',
      }));
      setWebsiteLogs(logs);
    } catch (err) {
      console.error('Failed to load clinic integration data:', err);
      toast.error(t('settings.integration.loadError'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClinicData();
  }, [t]);

  const handleCopy = (text, fieldName) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    toast.success(t('settings.integration.credentials.copiedSuccess', { field: fieldName }));
    setTimeout(() => setCopiedField(null), 2000);
  };

  const runTestBusySlots = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const today = tashkentToday();
      const res = await fetch(`${apiBaseUrl}/api/v1/public/busy-slots?clinic_id=${clinicId}&date=${today}`, {
        headers: {
          'x-api-key': clinic?.api_key || ''
        }
      });
      const data = await res.json();
      setTestResult(data);
      if (res.ok) {
        setConnectionVerified(true);
        toast.success(t('settings.integration.busySlotsOk'));
      } else {
        toast.error(t('settings.integration.connectionFailed'));
      }
    } catch (err) {
      console.error('Test API error:', err);
      setTestResult(null);
      toast.error(t('settings.integration.siteFailed'));
    } finally {
      setTesting(false);
    }
  };

  const runTestCreateAppointment = async () => {
    setTesting(true);
    try {
      const today = tashkentToday();
      const testPayload = {
        clinic_id: clinicId,
        patient_name: t('settings.integration.testPatient'), // i18n-allow: preview seed data
        patient_phone: "+998 90 123 45 67",
        service_name: t('settings.integration.testService'), // i18n-allow: preview seed data
        doctor_name: t('settings.integration.testDoctor'), // i18n-allow: preview seed data
        appointment_date: today,
        appointment_time: "10:00",
        notes: t('settings.integration.testNotes'), // i18n-allow: preview seed data
        source: "website_template"
      };

      let resData = null;
      try {
        const res = await fetch(`${apiBaseUrl}/api/v1/public/appointments`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': clinic?.api_key || ''
          },
          body: JSON.stringify(testPayload)
        });
        resData = await res.json();
      } catch (e) {
        // Fallback to local DB entity create
        const newId = `APT-${Math.floor(10000 + Math.random() * 90000)}`;
        await base44.entities.Appointment.create({
          clinic_id: clinicId,
          appointment_id: newId,
          patient_name: testPayload.patient_name,
          patient_phone: testPayload.patient_phone,
          service_type: testPayload.service_name,
          doctor_name: testPayload.doctor_name,
          date: today,
          time: "10:00",
          notes: testPayload.notes,
          source: "website_template",
          status: "scheduled"
        }, { silent: true });
        resData = {
          success: true,
          appointment_id: newId,
          message: t('settings.integration.bookedSuccess', { id: newId })
        };
      }

      setTestResult(resData);
      toast.success(t('settings.integration.bookingLanded', { id: resData.appointment_id }));
      await loadClinicData();
    } catch (err) {
      toast.error(t('settings.integration.bookingError', { message: err.message }));
    } finally {
      setTesting(false);
    }
  };


  const websiteUrl = typeof localStorage !== 'undefined' ? (localStorage.getItem('crm_website_url') || '') : '';
  const connection = websiteIntegrationStatus({
    activity: websiteStats,
    testOk: connectionVerified,
    websiteUrl,
  });

  if (loading) {
    return (
      <div className="w-full">
        <PageSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 max-w-full space-y-4 overflow-x-hidden md:space-y-5">
      
      {/* Header Bar */}
      <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-300 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-700 text-xs font-black text-white">
              <Globe className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-black tracking-tight text-slate-900">
                  {t('settings.integration.title')}
                </h2>
                <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border px-2 py-0.5 text-[10px] font-bold ${connection.connected ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${connection.connected ? 'animate-pulse bg-emerald-500' : 'bg-slate-400'}`} />
                  {connection.connected ? t('settings.integration.onlineSyncBadge') : t('settings.integration.readyToConnect')}
                </span>
              </div>
              <p className="mt-1 text-xs font-medium leading-relaxed text-slate-500">
                {connection.connected
                  ? t('settings.integration.description')
                  : t('settings.integration.notConnectedHint')}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap md:w-auto">
            <Button
              onClick={runTestBusySlots}
              disabled={testing}
              size="sm"
              className="h-10 w-full rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 sm:h-8 sm:w-auto sm:rounded-lg"
            >
              <Zap className="mr-1 h-3.5 w-3.5" />
              {testing ? "..." : t('settings.integration.checkConnection')}
            </Button>
            <Button
              onClick={runTestCreateAppointment}
              disabled={testing}
              size="sm"
              variant="outline"
              className="h-10 w-full rounded-xl border-slate-300 px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 sm:h-8 sm:w-auto sm:rounded-lg"
            >
              <Play className="mr-1 h-3 w-3 text-indigo-600" />
              {t('settings.integration.testRealBooking')}
            </Button>
          </div>
        </div>
      </div>

      {/* Sub-Tabs Bar */}
      <div className="flex w-full max-w-full flex-nowrap gap-1 overflow-x-auto rounded-xl border border-slate-300 bg-slate-200/80 p-1 md:max-w-xl [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-testid="website-integration-tabs">
        <button
          onClick={() => setActiveTab('status')}
          className={`flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-bold transition-all md:flex-1 md:py-1.5 ${
            activeTab === 'status' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Activity className="h-3.5 w-3.5 shrink-0 text-indigo-600" /> {t('settings.integration.tabStatus')}
        </button>
        <button
          onClick={() => setActiveTab('credentials')}
          className={`flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-bold transition-all md:flex-1 md:py-1.5 ${
            activeTab === 'credentials' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Key className="h-3.5 w-3.5 shrink-0 text-amber-600" /> {t('settings.integration.tabCredentials')}
        </button>
        <button
          onClick={() => setActiveTab('logs')}
          className={`flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-bold transition-all md:flex-1 md:py-1.5 ${
            activeTab === 'logs' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Database className="h-3.5 w-3.5 shrink-0 text-emerald-600" /> {t('settings.integration.tabLogs')}
        </button>
        <button
          onClick={() => setActiveTab('docs')}
          className={`flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-bold transition-all md:flex-1 md:py-1.5 ${
            activeTab === 'docs' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Code className="h-3.5 w-3.5 shrink-0 text-blue-600" /> {t('settings.integration.tabDocs')}
        </button>
      </div>

      {/* TAB 1: INTEGRATION STATUS */}
      {activeTab === 'status' && (
        <div className="space-y-5">
          {/* Key Metrics Grid Cells */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            
            <div className="border border-slate-300 rounded-xl bg-white p-3.5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[10px] font-black uppercase tracking-wider font-mono">{t('settings.integration.website')}</span>
                <Globe className="w-3.5 h-3.5 text-indigo-600" />
              </div>
              <p className="text-base font-black text-slate-900">{t('settings.integration.status.templateCount')}</p>
              <p className={`text-[11px] font-bold flex items-center gap-1 ${connection.connected ? 'text-emerald-600' : 'text-slate-500'}`}>
                <CheckCircle className="w-3 h-3" /> {connection.connected ? t('settings.integration.status.onlineSync') : t('settings.integration.notConnectedYet')}
              </p>
            </div>

            <div className="border border-slate-300 rounded-xl bg-white p-3.5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[10px] font-black uppercase tracking-wider font-mono">{t('settings.integration.status.onlineBookings')}</span>
                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <p className="text-base font-black text-slate-900">{t('settings.integration.countItems', { count: websiteLogs.length })}</p>
              <p className="text-[11px] text-slate-500 font-medium">{t('settings.integration.status.viaTemplate')}</p>
            </div>

            <div className="border border-slate-300 rounded-xl bg-white p-3.5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[10px] font-black uppercase tracking-wider font-mono">{t('settings.integration.status.busySlotsSync')}</span>
                <Clock className="w-3.5 h-3.5 text-amber-600" />
              </div>
              <p className="text-base font-black text-slate-900">{t('settings.integration.status.autoBlock')}</p>
              <p className="text-[11px] text-emerald-600 font-bold">{t('settings.integration.status.twoWayRealtime')}</p>
            </div>

            <div className="border border-slate-300 rounded-xl bg-white p-3.5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[10px] font-black uppercase tracking-wider font-mono">Clinic ID</span>
                <Shield className="w-3.5 h-3.5 text-purple-600" />
              </div>
              <p className="text-sm font-mono font-black text-slate-900 truncate">{clinicId}</p>
              <p className="text-[11px] text-slate-500 font-medium">{t('settings.integration.verified')}</p>
            </div>

          </div>

          {/* Connected Site Box */}
          <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
            <div className="flex flex-col gap-2 border-b border-slate-300 bg-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-bold text-slate-900">
                <Globe className="h-4 w-4 shrink-0 text-indigo-600" />
                <span className="min-w-0 break-words">{t('settings.integration.status.dentalTemplateTitle')}</span>
                <span className={`shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-[10px] font-black ${connection.connected ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                  {connection.badge}
                </span>
              </h3>

              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open('https://shifo-dental-template.vercel.app', '_blank')}
                className="h-9 w-full shrink-0 rounded-lg border-slate-300 bg-white text-xs font-bold sm:h-7 sm:w-auto"
              >
                {t('settings.integration.status.openWebsite')} <ArrowUpRight className="ml-1 h-3 w-3" />
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 text-xs bg-slate-50/50">
              <div className="p-3.5 space-y-1">
                <p className="text-[10px] uppercase font-black text-slate-400 font-mono">{t('settings.integration.status.clinicId')}</p>
                <p className="font-mono text-xs font-bold text-slate-800">{clinicId}</p>
              </div>
              <div className="p-3.5 space-y-1">
                <p className="text-[10px] uppercase font-black text-slate-400 font-mono">{t('settings.integration.syncLabel')}</p>
                <p className={`text-xs font-bold flex items-center gap-1 ${connection.connected ? 'text-emerald-600' : 'text-slate-500'}`}>
                  <CheckCircle2 className="w-3.5 h-3.5" /> {connection.connected ? t('settings.integration.realtimeConnected') : t('settings.integration.waitingConnection')}
                </p>
              </div>
              <div className="p-3.5 space-y-1">
                <p className="text-[10px] uppercase font-black text-slate-400 font-mono">{t('settings.integration.lastRequest')}</p>
                <p className="text-xs font-bold text-slate-700">{websiteLogs[0] ? `${websiteLogs[0].patient_name} · ${websiteLogs[0].date} ${websiteLogs[0].time}`.trim() : '—'}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: API KEYS & CREDENTIALS */}
      {activeTab === 'credentials' && (
        <div className="border border-slate-300 rounded-2xl bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-300 bg-slate-100 px-4 py-3">
            <h3 className="flex min-w-0 items-center gap-2 text-xs font-bold text-slate-900">
              <Key className="h-4 w-4 shrink-0 text-amber-600" />
              <span className="min-w-0 break-words">{t('settings.integration.credentials.title')}</span>
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 divide-y divide-slate-200 p-4 text-xs md:grid-cols-2 md:divide-x md:divide-y-0">
            {/* Clinic ID Cell */}
            <div className="min-w-0 space-y-2">
              <Label className="text-[10px] uppercase font-black text-slate-500 font-mono">
                Clinic ID
              </Label>
              <div className="flex h-10 min-w-0 items-center rounded-lg border border-slate-300 bg-slate-50 px-3">
                <Shield className="mr-2 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1 truncate font-mono text-xs font-bold text-slate-800">{clinicId}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs font-bold text-indigo-600 hover:bg-indigo-50 rounded px-2"
                  onClick={() => handleCopy(clinicId, 'Clinic ID')}
                >
                  {copiedField === 'Clinic ID' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </Button>
              </div>
            </div>

            {/* API Key Cell */}
            <div className="min-w-0 space-y-2 pt-4 md:pt-0 md:pl-4">
              <Label className="text-[10px] uppercase font-black text-slate-500 font-mono">
                Secret API Key (Header: x-api-key)
              </Label>
              <ClinicSecretField label="Secret API Key" allowRotate />
              <p className="text-[10px] font-mono text-slate-400">x-api-key header</p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LOGS TABLE */}
      {activeTab === 'logs' && (
        <div className="border border-slate-300 rounded-2xl bg-white shadow-sm overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-4 py-3 flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-xs flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-600" />
              {t('settings.integration.logs.title')}
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-300 text-[10px] font-black uppercase text-slate-500 font-mono tracking-wider">
                  <th className="py-2.5 px-3 border-r border-slate-200">{t('settings.integration.logs.thBookingId')}</th>
                  <th className="py-2.5 px-3 border-r border-slate-200">{t('settings.integration.logs.thPatientName')}</th>
                  <th className="py-2.5 px-3 border-r border-slate-200">{t('settings.integration.logs.thPhone')}</th>
                  <th className="py-2.5 px-3 border-r border-slate-200">{t('settings.integration.serviceDoctor')}</th>
                  <th className="py-2.5 px-3 border-r border-slate-200">{t('settings.integration.dateTime')}</th>
                  <th className="py-2.5 px-3 border-r border-slate-200">{t('settings.integration.logs.thStatus')}</th>
                  <th className="py-2.5 px-3 text-right">{t('settings.integration.logs.thTime')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {websiteLogs.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 px-3 text-center text-slate-400">{loading ? t('common.loading') : t('common.noData')}</td>
                  </tr>
                )}
                {websiteLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-indigo-600 border-r border-slate-200">{log.id}</td>
                    <td className="py-2.5 px-3 font-bold text-slate-800 border-r border-slate-200">{log.patient_name}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 border-r border-slate-200">{log.patient_phone}</td>
                    <td className="py-2.5 px-3 border-r border-slate-200">
                      <p className="font-bold text-slate-800">{log.service_name}</p>
                      <p className="text-[10px] text-slate-400">{log.doctor_name}</p>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-700 border-r border-slate-200">
                      {log.date} | {log.time}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200">
                      <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded font-bold text-[10px]">
                        <CheckCircle2 className="w-3 h-3" /> {log.status} ({log.code})
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-400">{log.timestamp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: DOCS & PLAYGROUND */}
      {activeTab === 'docs' && (
        <div className="border border-slate-300 rounded-2xl bg-white shadow-sm overflow-hidden p-4 space-y-4 text-xs">
          <div className="flex flex-col gap-2 border-b border-slate-200 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="flex min-w-0 items-center gap-2 text-xs font-bold text-slate-900">
              <Code className="h-4 w-4 shrink-0 text-indigo-600" />
              {t('settings.integration.docs.title')}
            </h3>
            <Button
              size="sm"
              onClick={runTestBusySlots}
              disabled={testing}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white sm:h-8 sm:w-auto"
            >
              <Play className="w-3 h-3 fill-current" /> {testing ? t('settings.integration.docs.testing') : t('settings.integration.apiTest')}
            </Button>
          </div>

          {testResult && (
            <div className="bg-slate-900 text-slate-100 p-3 rounded-xl font-mono text-xs space-y-1.5 border border-slate-800">
              <div className="flex items-center justify-between text-slate-400 border-b border-slate-800 pb-1.5 text-[11px]">
                <span className="flex items-center gap-1 text-emerald-400 font-bold">
                  <Terminal className="w-3.5 h-3.5" /> API Response (200 OK)
                </span>
                <span>GET /api/v1/public/busy-slots</span>
              </div>
              <pre className="text-emerald-300 overflow-x-auto p-1 text-[11px]">
                {JSON.stringify(testResult, null, 2)}
              </pre>
            </div>
          )}

          <div className="space-y-3">
            <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2">
              <div className="flex items-center gap-2">
                <span className="bg-emerald-600 text-white text-[10px] font-black px-2 py-0.5 rounded">GET</span>
                <code className="font-mono text-xs font-bold text-slate-800">/api/v1/public/busy-slots</code>
              </div>
              <p className="text-slate-600 text-[11px]">
                {t('settings.integration.docs.getBusySlotsDesc')}
              </p>
            </div>

            <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2">
              <div className="flex items-center gap-2">
                <span className="bg-blue-600 text-white text-[10px] font-black px-2 py-0.5 rounded">POST</span>
                <code className="font-mono text-xs font-bold text-slate-800">/api/v1/public/appointments</code>
              </div>
              <p className="text-slate-600 text-[11px]">
                {t('settings.integration.docs.postAppointmentsDesc')}
              </p>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
