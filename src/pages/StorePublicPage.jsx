import { useEffect, useState } from 'react';
import { MyClinicLogoImage } from '@/components/ui/ShifoCrmLogo';
import { useTranslation } from '@/i18n/LanguageContext';

/**
 * Public store pages. /privacy and /terms are canonical.
 * /maxfiylik redirects to /privacy. /oferta stays the card-charge offer, which is not the terms page.
 */
const COPY = {
  uz: {
    privacy: [
      // i18n-allow: official legal body
      ['Xizmat', 'EvroDent — stomatologiya klinikalari uchun CRM tizimi (https://app-shahobidin-4.vercel.app).'],
      // i18n-allow: official legal body
      ['Qanday ma’lumot yig‘iladi', 'Google orqali kirishda: ism, email manzil va Google hisobining identifikatori (profil rasmi saqlanmaydi). Ro‘yxatdan o‘tishda: telefon raqami, klinika nomi va klinika ID. Parol bilan kirishda: login va parolning shifrlangan (hash) ko‘rinishi. CRM ichida klinika kiritgan bemor, qabul va to‘lov yozuvlari.'],
      // i18n-allow: official legal body
      ['Nima uchun ishlatiladi', 'Ma’lumot faqat hisob ochish, tizimga kirish va CRM ishlashi uchun ishlatiladi. Reklama uchun ishlatilmaydi.'],
      // i18n-allow: official legal body
      ['Uchinchi tomonlar', 'Ma’lumot sotilmaydi va uchinchi tomonlarga berilmaydi. Faqat xizmatni ishlatish uchun hosting va ma’lumotlar bazasi provayderlari (Vercel, Supabase) orqali o‘tadi va saqlanadi. Google faqat kirishni tasdiqlaydi.'],
      // i18n-allow: official legal body
      ['Klinika va bemor ma’lumotlari', 'CRM ga kiritilgan bemor va klinika ma’lumotlari klinikaga tegishli. Ularga faqat shu klinikaning xodimlari kira oladi.'],
      // i18n-allow: official legal body
      ['Mobil ilova', 'Mobil ilova karta raqami va CVV ni so‘ramaydi. Sessiya qurilmaning himoyalangan xotirasida turadi, parol qurilmada saqlanmaydi.'],
      // i18n-allow: official legal body
      ['O‘chirish', 'Hisob va ma’lumotni o‘chirish uchun klinika administratoriga yoki EvroDent qo‘llab-quvvatlashiga murojaat qiling. Hisobni o‘chirish tartibi: /delete-account'],
      ['Aloqa', 'hello@shifo.uz'],
    ],
    terms: [
      // i18n-allow: official legal body
      ['Xizmat', 'EvroDent stomatologiya klinikalariga CRM tizimini «mavjud holicha» (as is) taqdim etadi. Uzluksiz ishlashiga va biror natijaga kafolat berilmaydi.'],
      // i18n-allow: official legal body
      ['Hisob uchun javobgarlik', 'Foydalanuvchi o‘z hisobi, parol va Google hisobining xavfsizligi uchun javobgar. Klinika administratori o‘z xodimlarining kirish huquqini boshqaradi.'],
      // i18n-allow: official legal body
      ['Ruxsat etilgan foydalanish', 'Tizimdan qonunga zid maqsadda, boshqa klinika ma’lumotlariga ruxsatsiz kirish uchun yoki xizmat ishini buzish uchun foydalanish mumkin emas. Bemor ma’lumotlarini qonun talablariga rioya qilgan holda kiritish klinikaning mas’uliyati.'],
      // i18n-allow: official legal body
      ['Ma’lumotlar', 'Ma’lumot qanday ishlatilishi Maxfiylik siyosatida yozilgan: /privacy'],
      // i18n-allow: official legal body
      ['O‘zgartirish', 'EvroDent shartlarni yangilashi mumkin. Yangi shartlar shu sahifada e’lon qilinadi; xizmatdan foydalanishni davom ettirish yangilangan shartlarni qabul qilishni bildiradi.'],
      ['Aloqa', 'hello@shifo.uz'],
    ],
    deletion: [
      // i18n-allow: official legal body
      ['Ilovaning ichida', 'Hisob bo‘limida «Hisobni o‘chirish» ni bosing va tasdiqlash oynasida «O‘chirish» ni tanlang. Parol so‘ralmaydi.'],
      // i18n-allow: official legal body
      ['Nima o‘chadi', 'Xodim logini yopiladi. Bemorlar, qabullar va to‘lovlar o‘chirilmaydi. Oxirgi administrator bo‘lsa, login yopiladi va klinika saqlanadi.'],
      // i18n-allow: official legal body
      ['Agar so‘rov tugamasa', 'Ilova qo‘llab-quvvatlash havolasini ko‘rsatadi. Parolni yozmang.'],
      // i18n-allow: official legal body
      ['Hisobsiz so‘rov', 'Ilovaga kira olmasangiz, klinika ID va loginni https://t.me/dentist_shaxin ga yozing. Parolni yozmang.'],
    ],
  },
  ru: {
    privacy: [
      ['Сервис', 'EvroDent — CRM-система для стоматологических клиник (https://app-shahobidin-4.vercel.app).'],
      ['Какие данные', 'При входе через Google: имя, email и идентификатор аккаунта Google (фото профиля не сохраняется). При регистрации: телефон, название и ID клиники. При входе по паролю: логин и хеш пароля. Внутри CRM: записи о пациентах, приёмах и оплатах, которые вносит клиника.'],
      ['Для чего', 'Данные используются только для создания аккаунта, входа и работы CRM. Для рекламы они не используются.'],
      ['Третьи лица', 'Данные не продаются и не передаются третьим лицам. Они проходят и хранятся только у провайдеров хостинга и базы данных (Vercel, Supabase). Google лишь подтверждает вход.'],
      ['Данные клиники и пациентов', 'Данные пациентов и клиники принадлежат клинике. Доступ к ним есть только у сотрудников этой клиники.'],
      ['Мобильное приложение', 'Мобильное приложение не запрашивает номер карты и CVV. Сессия лежит в защищённом хранилище устройства, пароль на устройстве не хранится.'],
      ['Удаление', 'Чтобы удалить аккаунт или данные, обратитесь к администратору клиники или в поддержку EvroDent. Порядок удаления аккаунта: /delete-account'],
      ['Контакт', 'hello@shifo.uz'],
    ],
    terms: [
      ['Сервис', 'EvroDent предоставляет CRM стоматологическим клиникам «как есть» (as is). Бесперебойная работа и конкретный результат не гарантируются.'],
      ['Ответственность за аккаунт', 'Пользователь отвечает за безопасность своего аккаунта, пароля и аккаунта Google. Администратор клиники управляет доступом своих сотрудников.'],
      ['Допустимое использование', 'Нельзя использовать систему в противоправных целях, для несанкционированного доступа к данным других клиник и для нарушения работы сервиса. Внесение данных пациентов в соответствии с законом — ответственность клиники.'],
      ['Данные', 'Как используются данные — в Политике конфиденциальности: /privacy'],
      ['Изменения', 'EvroDent может обновлять условия. Новые условия публикуются на этой странице; продолжение использования означает согласие с ними.'],
      ['Контакт', 'hello@shifo.uz'],
    ],
    deletion: [
      ['В приложении', 'Откройте «Аккаунт» → «Удалить аккаунт» и подтвердите в окне. Пароль не запрашивается.'],
      ['Что удаляется', 'Закрывается логин сотрудника. Пациенты, приёмы и оплаты не удаляются. Если это последний администратор, вход закрывается, а клиника сохраняется.'],
      ['Если запрос не завершился', 'Приложение показывает ссылку на поддержку. Пароль не отправляйте.'],
      ['Без входа', 'Если войти не получается, напишите ID клиники и логин на https://t.me/dentist_shaxin. Пароль не отправляйте.'],
    ],
  },
  en: {
    privacy: [
      ['Service', 'EvroDent is a CRM for dental clinics (https://app-shahobidin-4.vercel.app).'],
      ['Data collected', 'With Google sign-in: name, email, and the Google account identifier (the profile picture is not stored). At registration: phone number, clinic name, and clinic ID. With password sign-in: username and a hash of the password. Inside the CRM: patient, visit, and payment records the clinic enters.'],
      ['Use', 'Data is used only to create the account, sign in, and run the CRM. It is not used for advertising.'],
      ['Third parties', 'Data is not sold or shared with third parties. It passes through and is stored only with the hosting and database providers (Vercel, Supabase). Google only confirms the sign-in.'],
      ['Clinic and patient data', 'Patient and clinic data belongs to the clinic. Only that clinic’s staff can access it.'],
      ['Mobile app', 'The mobile app does not ask for a card number or CVV. The session stays in the device secure store and the password is not stored on the device.'],
      ['Deletion', 'To delete an account or data, contact the clinic administrator or EvroDent support. Account deletion steps: /delete-account'],
      ['Contact', 'hello@shifo.uz'],
    ],
    terms: [
      ['Service', 'EvroDent provides the CRM to dental clinics “as is”. Uninterrupted operation or any particular result is not guaranteed.'],
      ['Account responsibility', 'Users are responsible for the security of their account, password, and Google account. The clinic administrator manages access for the clinic’s staff.'],
      ['Acceptable use', 'The system must not be used for unlawful purposes, to access another clinic’s data without permission, or to disrupt the service. Entering patient data in line with the law is the clinic’s responsibility.'],
      ['Data', 'How data is used is described in the Privacy policy: /privacy'],
      ['Changes', 'EvroDent may update these terms. New terms are published on this page; continuing to use the service means accepting them.'],
      ['Contact', 'hello@shifo.uz'],
    ],
    deletion: [
      ['In the app', 'Open Account, tap Delete account, and confirm in the dialog. No password is asked.'],
      ['What is removed', 'The staff login is closed. Patients, visits, and payments are not deleted. If this is the last administrator, sign-in closes and the clinic is kept.'],
      ['If the request does not finish', 'The app shows the support link. Do not send the password.'],
      ['Without signing in', 'If you cannot sign in, send the clinic ID and username to https://t.me/dentist_shaxin. Do not send the password.'],
    ],
  },
};

const LANGS = [
  ['uz', 'O‘zbek'], // i18n-allow: proper name
  ['ru', 'Русский'],
  ['en', 'English'],
];

export default function StorePublicPage({ page = 'privacy' }) {
  const { t, changeLanguage } = useTranslation();
  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem('app_language') || 'uz'; } catch { return 'uz'; }
  });
  const copy = COPY[lang] || COPY.uz;
  const isDelete = page === 'delete';
  const isTerms = page === 'terms';
  const title = isDelete ? t('remaining.public.deleteTitle') : isTerms ? t('remaining.public.termsTitle') : t('remaining.public.privacyTitle');
  const sections = isDelete ? copy.deletion : isTerms ? copy.terms : copy.privacy;

  useEffect(() => {
    const prev = document.title;
    document.title = `${title} — EvroDent`;
    return () => { document.title = prev; };
  }, [title]);

  return (
    <div className="min-h-full overflow-y-auto bg-slate-50 px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 flex gap-2">
          {LANGS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setLang(id);
                changeLanguage(id);
                try { localStorage.setItem('app_language', id); } catch { /* ignore */ }
              }}
              className={`rounded-full px-3 py-1 text-xs font-bold ${lang === id ? 'bg-[#1499AD] text-white' : 'bg-white text-slate-600'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="rounded-3xl border border-white bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-9">
          <MyClinicLogoImage variant="light" className="mb-5 h-12 w-auto" />
          <h1 className="text-2xl font-black tracking-tight">{title}</h1>
          <div className="mt-6 space-y-5">
            {sections.map(([heading, body]) => (
              <section key={heading}>
                <h2 className="text-sm font-extrabold text-[#0E7484]">{heading}</h2>
                <p className="mt-1 text-sm font-medium leading-relaxed text-slate-600">{body}</p>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
