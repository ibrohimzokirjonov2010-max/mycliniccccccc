// Saqlangan davolash rejasi qulflanadi: unga xizmat qo'shib, o'chirib yoki
// narx/tishlarini o'zgartirib bo'lmaydi. Faqat to'lov va "bajarildi / jarayonda"
// belgilari ruxsat etiladi. Yangi xizmat kerak bo'lsa - YANGI reja yaratiladi.
import { translate } from './appTranslate.js';

export const PLAN_LOCKED_TOOLTIP = translate('remaining.lib.planLockedTooltip');
export const PLAN_LOCKED_BADGE = translate('remaining.lib.planLockedBadge');
export const PLAN_LOCKED_ADD_PROMPT = translate('remaining.lib.planLockedAdd');
export const PLAN_LOCKED_TOAST = translate('remaining.lib.planLockedToast');

const DRAFT_STATUSES = ['draft', 'qoralama'];

// Bazada mavjud (saqlangan) har bir reja qulflangan, faqat qoralama bundan mustasno.
export function isPlanLocked(plan) {
  if (!plan || !plan.id) return false;
  return !DRAFT_STATUSES.includes(String(plan.status || '').trim().toLowerCase());
}
