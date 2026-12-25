import { toast } from 'sonner';
import { translate } from '@/i18n/translate';

/** After a plan or payment is saved, offer a new appointment for the same patient and doctor. */
export function offerNextAppointment(navigate, { patientId, patientName, doctorId, doctorName } = {}) {
  if (!patientId && !patientName) return;
  toast(translate('remaining.appointments.nextVisitTitle'), {
    description: patientName
      ? translate('remaining.appointments.nextVisitForPatient', { name: patientName })
      : translate('remaining.appointments.nextVisitForThisPatient'),
    duration: 8000,
    action: {
      label: translate('remaining.appointments.nextVisitTitle'),
      onClick: () => navigate('/appointments', {
        state: {
          nextAppointment: {
            patientId: patientId || '',
            patientName: patientName || '',
            doctorId: doctorId || '',
            doctorName: doctorName || '',
          },
        },
      }),
    },
  });
}
