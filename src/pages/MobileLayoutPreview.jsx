import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import AppointmentModal from '@/components/appointments/AppointmentModal';
import DayStageCard from '@/components/appointments/DayStageCard';

const DOCTORS = [{ id: 'd1', name: 'TEST Mobil Doktor' }];

const SERVICES = [
  { id: 's1', name: 'Kanal davolash (3 kanal)', price: 400000, category: 'TERAPIYA( ENDO +PLOMBA)' },
  { id: 's2', name: '4 kanalli tish davolash', price: 340000, category: 'TERAPIYA( ENDO +PLOMBA)' },
  { id: 's3', name: 'Pulpotomiya', price: 450000, category: 'TERAPIYA( ENDO +PLOMBA)' },
  { id: 's4', name: 'Plomba (1 sirt)', price: 180000, category: 'TERAPIYA( ENDO +PLOMBA)' },
  { id: 's5', name: 'Tish tozalash', price: 150000, category: 'GIGIENA VA PROFILAKTIKA' },
  { id: 's6', name: "Tish sug'urish (oddiy)", price: 200000, category: 'XIRURGIYA' },
];

const STAGES = [
  { id: 'c1', status: 'Scheduled', patient_id: 'p1', patient_name: 'Botirlai Aliyev', doctor_name: 'TEST Mobil Doktor', time: '14:00' },
  { id: 'c2', status: 'Waiting', patient_id: 'p1', patient_name: 'Botirlai Aliyev', doctor_name: 'TEST Mobil Doktor', time: '14:00' },
  { id: 'c3', status: 'In Progress', patient_id: 'p1', patient_name: 'Botirlai Aliyev', doctor_name: 'TEST Mobil Doktor', time: '14:00' },
  { id: 'c4', status: 'Completed', patient_id: 'p1', patient_name: 'Botirlai Aliyev', doctor_name: 'TEST Mobil Doktor', time: '14:00' },
  { id: 'c5', status: 'No-Show', patient_id: 'p1', patient_name: 'Botirlai Aliyev', doctor_name: 'TEST Mobil Doktor', time: '14:00' },
];

/**
 * DEV-only mocked screens for the mobile sheet, service title, and day cards.
 * It does not read or write the clinic database.
 */
export default function MobileLayoutPreview() {
  const [params] = useSearchParams();
  const view = params.get('view') || 'sheet';
  const canPay = params.get('pay') === '1';

  useEffect(() => {
    const root = document.documentElement;
    const prev = root.style.getPropertyValue('--app-safe-bottom');
    root.style.setProperty('--app-safe-bottom', '34px');
    return () => {
      if (prev) root.style.setProperty('--app-safe-bottom', prev);
      else root.style.removeProperty('--app-safe-bottom');
    };
  }, []);

  if (view === 'title') {
    return (
      <div className="min-h-screen bg-[#F4F7F9]">
        <Dialog open onOpenChange={() => {}}>
          <DialogContent className="w-screen max-w-none max-h-[88dvh] p-0 border-none rounded-t-[28px] rounded-b-none bg-white outline-none overflow-hidden flex flex-col shadow-2xl !left-0 !top-auto !bottom-0 !translate-x-0 !translate-y-0" aria-describedby={undefined}>
            <DialogHeader className="shrink-0">
              <div className="px-5 pt-3 pb-2">
                <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-200" />
                <div className="flex items-center gap-3">
                  <span className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600 grid place-items-center shrink-0" />
                  <div className="flex-1 min-w-0 text-left">
                    <DialogTitle title="Xizmat Ma'lumotlarini O'zgartirish" className="block truncate whitespace-nowrap text-[15px] font-extrabold leading-none text-slate-900">Xizmat Ma'lumotlarini O'zgartirish</DialogTitle>
                    <p className="text-[13px] font-semibold text-slate-400 uppercase tracking-wider mt-0.5">Xizmatlar katalogi</p>
                  </div>
                  <button type="button" aria-label="Yopish" className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 grid place-items-center shrink-0">×</button>
                </div>
              </div>
            </DialogHeader>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  if (view === 'stages') {
    return (
      <div className="min-h-screen bg-[#F4F7F9] px-3 py-4" data-testid="stage-preview">
        {STAGES.map((app) => (
          <DayStageCard
            key={app.id}
            app={app}
            doctorName={app.doctor_name}
            timeLabel={app.time}
            canPay={canPay}
            onStatus={() => {}}
            onTreat={() => {}}
            onPay={() => {}}
            onRebook={() => {}}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-200">
      <AppointmentModal
        open
        onClose={() => {}}
        patients={[{ id: 'p1', full_name: 'Botirlai Aliyev', phone: '+998901112233' }]}
        services={SERVICES}
        allAppointments={[]}
        prefillDate="2026-12-13"
        prefillTime="14:00"
        prefillDoctorId="d1"
        initialDoctors={DOCTORS}
        prefillPatientId="p1"
        prefillPatientName="Botirlai Aliyev"
        prefillServiceId="s1"
        prefillServiceName="Kanal davolash (3 kanal)"
        prefillPrice={400000}
        skipRemoteLoad
        onSaved={() => {}}
      />
    </div>
  );
}
