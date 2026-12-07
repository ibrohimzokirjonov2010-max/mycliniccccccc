import { toast } from 'sonner';

/** After a plan or payment is saved, offer a new appointment for the same patient and doctor. */
export function offerNextAppointment(navigate, { patientId, patientName, doctorId, doctorName } = {}) {
  if (!patientId && !patientName) return;
  toast('Keyingi qabul', {
    description: patientName ? `${patientName} uchun yangi qabul ochilsinmi?` : 'Shu bemor uchun yangi qabul ochilsinmi?',
    duration: 8000,
    action: {
      label: 'Keyingi qabul',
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
