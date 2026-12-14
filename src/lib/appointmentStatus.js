/**
 * Appointment status — yagona manba (calendar, bemor kartasi, modal, eksport).
 * DB qiymatlari: Scheduled | Waiting | In Progress | Completed | Cancelled | No-Show.
 * Tezkor tugmalar: Keldi = Waiting, Qabulda = In Progress, Kelmadi = No-Show.
 */
export const APPOINTMENT_STATUSES = ['Scheduled', 'Waiting', 'In Progress', 'Completed', 'Cancelled', 'No-Show'];

const LABELS = {
  Scheduled: { uz: 'Rejalashtirilgan', ru: 'Запланировано', en: 'Scheduled' },
  Waiting: { uz: 'Keldi', ru: 'Пришёл', en: 'Arrived' },
  'In Progress': { uz: 'Qabulda', ru: 'На приёме', en: 'In chair' },
  Completed: { uz: 'Tugallangan', ru: 'Завершено', en: 'Completed' },
  Cancelled: { uz: 'Bekor qilingan', ru: 'Отменено', en: 'Cancelled' },
  'No-Show': { uz: 'Kelmadi', ru: 'Не пришёл', en: 'No-show' },
};

/** Any legacy/localized value -> canonical DB status. */
export function normalizeAppointmentStatus(raw) {
  const s = String(raw || '').trim().toLowerCase().replace(/[_\s-]+/g, '');
  if (!s) return 'Scheduled';
  if (['completed', 'complete', 'done', 'tugallandi', 'tugallangan', 'bajarildi', 'завершено'].includes(s)) return 'Completed';
  if (s.startsWith('cancel') || s.startsWith('bekor') || s === 'отменено') return 'Cancelled';
  if (['noshow', 'kelmadi', 'kelmagan', 'неявился', 'непришёл', 'непришел'].includes(s)) return 'No-Show';
  if (['inprogress', 'jarayonda', 'qabulda', 'наприёме'].includes(s)) return 'In Progress';
  if (['waiting', 'arrived', 'keldi', 'kutmoqda', 'kutilmoqda', 'пришёл'].includes(s)) return 'Waiting';
  return 'Scheduled'; // scheduled / planned / confirmed / tasdiqlangan
}

export function appointmentStatusLabel(raw, language = 'uz') {
  const key = normalizeAppointmentStatus(raw);
  const l = LABELS[key];
  return l[language] || l.uz;
}

/**
 * One card palette for the mobile day row and the desktop day grid.
 * Kutilmoqda blue, Keldi green, Qabulda purple, Tugadi teal, Kelmadi red.
 */
export const APPOINTMENT_STATUS_CARD_CLASS = {
  Scheduled: 'bg-[#EEF4FF] border-[#D6E3FB] text-[#1d4ed8] border-l-[4px] border-l-[#1d6ff2]',
  Waiting: 'bg-emerald-50 border-emerald-200 text-emerald-900 border-l-[4px] border-l-emerald-600',
  'In Progress': 'bg-purple-50 border-purple-200 text-purple-900 border-l-[4px] border-l-purple-600',
  Completed: 'bg-teal-50 border-teal-200 text-teal-900 border-l-[4px] border-l-teal-700',
  Cancelled: 'bg-slate-50 border-slate-200 text-slate-600 border-l-[4px] border-l-slate-400',
  'No-Show': 'bg-rose-50 border-rose-200 text-rose-800 border-l-[4px] border-l-rose-600',
};

/** Small pill badge colours. */
export const APPOINTMENT_STATUS_BADGE_CLASS = {
  Scheduled: 'bg-blue-50 text-blue-700 border-blue-200',
  Waiting: 'bg-amber-50 text-amber-800 border-amber-200',
  'In Progress': 'bg-cyan-50 text-cyan-700 border-cyan-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
  'No-Show': 'bg-slate-100 text-slate-600 border-slate-200',
};

export const QUICK_STATUS_ACTIONS = [
  { status: 'Waiting', label: 'Keldi' },
  { status: 'In Progress', label: 'Qabulda' },
  { status: 'No-Show', label: 'Kelmadi' },
];
