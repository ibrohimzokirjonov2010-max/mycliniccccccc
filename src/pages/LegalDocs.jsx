import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { MyClinicLogoImage } from '@/components/ui/ShifoCrmLogo';
import { useTranslation } from '@/i18n/LanguageContext';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { CONSENT_VERSION } from '@/config/cardBinding';
import { LANDING_PLANS, LANDING_CONTACT, TRIAL_DAYS, formatSoom } from '@/config/landingPricing';

/**
 * Oferta va Maxfiylik siyosati — ro'yxatdan o'tishdagi "avtomatik yechish" roziligi uchun.
 * DIQQAT: bu matn loyiha asosida yozilgan; ommaga ochishdan oldin yurist tekshiruvidan o'tkazing.
 * Matn o'zgarsa CONSENT_VERSION (src/config/cardBinding.js) ni ham oshiring.
 */
const DOCS = {
  offer: {
    title: 'Ommaviy oferta (xizmat ko\'rsatish shartlari)', // i18n-allow: official legal body
    sections: () => [
      ['Xizmat', `My Clinic — stomatologik klinikalar uchun bulutli CRM. Tariflar: ${LANDING_PLANS.map((p) => `${p.name} — ${formatSoom(p.priceUzs)} so'm/oy`).join(', ')}.`], // i18n-allow: official legal body
      ['Bepul sinov', `Ro'yxatdan o'tgach ${TRIAL_DAYS} kunlik bepul sinov ochiladi. Sinov davrida pul yechilmaydi.`], // i18n-allow: official legal body
      ['Avtomatik yechish', `Karta biriktirilgan bo'lsa, sinov tugagan kuni tanlangan tarifning oylik narxi Click orqali shu kartadan avtomatik yechiladi va obuna 1 oyga uzaytiriladi. Keyingi oylar uchun to'lov shartlari to'lov paytida alohida ma'lum qilinadi.`], // i18n-allow: official legal body
      ['Muvaffaqiyatsiz to\'lov', `Pul yechilmasa, hisob "qarzdor" holatiga o'tadi va muddat tugagach kirish yopiladi. Qayta urinishlar qisqa muddat ichida amalga oshirilishi mumkin.`], // i18n-allow: official legal body
      ['Bekor qilish', `Avtomatik yechishni sinov tugashidan oldin qo'llab-quvvatlash xizmatiga (${LANDING_CONTACT.telegramUrl}) yozib bekor qilish mumkin.`], // i18n-allow: official legal body
    ],
  },
  privacy: {
    title: 'Maxfiylik siyosati', // i18n-allow: official legal body
    sections: () => [
      ['Karta ma\'lumotlari', 'Karta raqami va amal qilish muddati faqat to\'lov provayderi Click ga uzatiladi. My Clinic karta raqamini va CVV ni saqlamaydi va jurnalga yozmaydi.'], // i18n-allow: official legal body
      ['Nimalar saqlanadi', 'Click bergan karta tokeni (faqat server tomonda, yopiq jadvalda), maskalangan karta raqami (oxirgi 4 raqam), amal qilish muddati, rozilik vaqti va rozilik matni versiyasi.'], // i18n-allow: official legal body
      ['Foydalanish maqsadi', 'Saqlangan token faqat tanlangan tarif uchun obuna to\'lovini yechishda ishlatiladi.'], // i18n-allow: official legal body
      ['Aloqa', `Savollar uchun: ${LANDING_CONTACT.telegramUrl}`], // i18n-allow: official legal body
    ],
  },
};

export default function LegalDocs({ doc = 'offer' }) {
  const { t, language } = useTranslation();
  const data = DOCS[doc] || DOCS.offer;
  useEffect(() => {
    const prev = document.title;
    document.title = `${data.title} — EvroDent`;
    return () => { document.title = prev; };
  }, [data.title]);

  return (
    <div className="h-full overflow-y-auto bg-slate-50 px-4 py-8 font-inter text-slate-900">
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Link to="/register" className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-teal-600">
            <ChevronLeft className="h-4 w-4" /> {t('legal.backToRegister')}
          </Link>
          <LanguageSwitcher variant="minimal" />
        </div>
        <div className="rounded-3xl border border-white bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-9">
          <MyClinicLogoImage variant="light" className="mb-5 h-12 w-auto" />
          <h1 className="text-2xl font-black tracking-tight">{data.title}</h1>
          <p className="mt-1 text-[11px] font-bold uppercase tracking-widest text-slate-400">{t('legal.version', { version: CONSENT_VERSION })}</p>
          {language !== 'uz' ? <p className="mt-3 text-xs font-semibold text-amber-700">{t('legal.originalNotice')}</p> : null}
          <div className="mt-6 space-y-5">
            {data.sections().map(([h, t]) => (
              <section key={h}>
                <h2 className="text-sm font-extrabold text-teal-700">{h}</h2>
                <p className="mt-1 text-sm font-medium leading-relaxed text-slate-600">{t}</p>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
