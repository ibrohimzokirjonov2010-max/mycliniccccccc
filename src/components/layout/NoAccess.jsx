import { ShieldOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from '@/i18n/LanguageContext';

const COPY = {
  uz: {
    title: "Ruxsat yo'q",
    body: "Bu sahifa sizning rolingiz uchun ochiq emas. Administrator ruxsat bersa, sahifa ochiladi.",
    back: 'Boshqaruvga qaytish',
  },
  ru: {
    title: 'Нет доступа',
    body: 'Эта страница закрыта для вашей роли. Она откроется, если администратор выдаст доступ.',
    back: 'К панели',
  },
  en: {
    title: 'No access',
    body: 'This page is closed for your role. It opens when an administrator grants it.',
    back: 'Back to the dashboard',
  },
};

export default function NoAccess() {
  const { language } = useTranslation();
  const text = COPY[language] || COPY.uz;
  return (
    <div className="flex items-center justify-center min-h-[60vh] px-6" data-testid="no-access">
      <div className="text-center max-w-md">
        <div className="w-16 h-16 bg-amber-50 rounded-3xl flex items-center justify-center mx-auto mb-6">
          <ShieldOff className="w-8 h-8 text-amber-500" />
        </div>
        <h1 className="text-xl font-black text-slate-900 tracking-tight mb-2">{text.title}</h1>
        <p className="text-sm font-medium text-slate-500 mb-8">{text.body}</p>
        <Link
          to="/"
          className="inline-flex items-center px-6 py-3 bg-slate-900 text-white rounded-2xl font-bold text-sm hover:bg-slate-800"
        >
          {text.back}
        </Link>
      </div>
    </div>
  );
}
