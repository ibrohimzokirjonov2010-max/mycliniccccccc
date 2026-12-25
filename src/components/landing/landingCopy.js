import { TRIAL_DAYS } from '@/config/landingPricing';
import {
  BENEFITS, FAQ, FEATURES, FINAL_CTA, HERO, NAV_LINKS, PROBLEMS, QUICK_FACTS, SHOWCASE, STEPS,
} from './landingContent';

const UZ = { NAV_LINKS, HERO, QUICK_FACTS, PROBLEMS, FEATURES, SHOWCASE, STEPS, BENEFITS, FAQ, FINAL_CTA };

const RU = {
  NAV_LINKS: [
    { id: 'imkoniyatlar', label: 'Возможности' },
    { id: 'tariflar', label: 'Тарифы' },
    { id: 'faq', label: 'FAQ' },
  ],
  HERO: {
    badge: 'CRM для стоматологических клиник',
    titleLead: 'Забудьте бумажный журнал —',
    titleAccent: 'клиника в одном месте, под контролем',
    text: 'Пациенты, зубная карта FDI, планы лечения, сетка записей, оплаты и долги — всё на телефоне и компьютере. Пациенту автоматически уходит напоминание в Telegram.',
    primaryCta: `Начать бесплатно на ${TRIAL_DAYS} дней`,
    secondaryCta: 'Смотреть возможности',
    perks: ['Банковская карта не нужна', 'Полностью работает на телефоне', 'Узбекский, русский и английский'],
  },
  QUICK_FACTS: [
    { icon: 'tooth', title: 'Зубная карта FDI', text: 'Постоянные и молочные зубы' },
    { icon: 'send', title: 'Напоминания в Telegram', text: 'Пациент не забудет визит' },
    { icon: 'wallet', title: 'Контроль долгов', text: 'Ни один сум не теряется' },
    { icon: 'staff', title: 'Сотрудники и зарплата', text: 'Расчёт автоматический' },
  ],
  PROBLEMS: {
    eyebrow: 'Знакомые ситуации?',
    title: 'Проблемы, с которыми сталкивается каждый стоматолог',
    text: 'Вести клинику в тетради, Excel и телефонных напоминаниях дорого. EvroDent закрывает каждую из них.',
    items: [
      { icon: 'book', pain: 'Бумажный журнал и карты', detail: 'Карта пациента теряется, поиск долгий, историю лечения не найти.', fix: 'Все пациенты в базе: имя, телефон, история, рентген — одним поиском.' },
      { icon: 'coins', pain: 'Долги теряются', detail: 'Кто сколько должен — в памяти или в тетради. Если не напомнить, деньги не вернутся.', fix: 'Список должников и остаток каждого пациента всегда перед глазами.' },
      { icon: 'userx', pain: 'Пациент не приходит', detail: 'Кресло пустует, время и доход теряются, дневной план срывается.', fix: 'Автоматическое напоминание в Telegram, список неявившихся и повторный вызов.' },
      { icon: 'tags', pain: 'Цены путаются', detail: 'Каждый врач называет свою цену, с пациентом возникает недопонимание.', fix: 'Единый прайс услуг — план и оплата считаются по нему.' },
      { icon: 'tooth', pain: 'Зубная карта и план лечения', detail: 'Какой зуб вылечен и какой следующий этап — на бумаге теряется.', fix: 'Зубная карта FDI, история зуба и поэтапные планы лечения.' },
      { icon: 'wallet', pain: 'Оплаты без контроля', detail: 'Сколько в кассе и кто сколько заплатил — к концу месяца цифры не сходятся.', fix: 'Наличные, карта и перевод записываются точно по пациенту и плану.' },
    ],
  },
  FEATURES: {
    eyebrow: 'Возможности',
    title: 'Всё, что нужно вашей клинике',
    text: 'Все разделы ниже уже есть в EvroDent — отдельную программу ставить не нужно.',
    items: [
      { icon: 'users', title: 'База пациентов', plan: 'Basic', points: ['Карта пациента: телефон, адрес, заметки', 'Быстрый поиск и экспорт в Excel', 'История лечения и оплат в одном месте', 'Привязка профиля Telegram'] },
      { icon: 'tooth', title: 'Зубная карта (FDI)', plan: 'Basic', points: ['Зубы взрослых с номерами FDI', 'Молочные зубы появляются автоматически по возрасту', 'История и состояние каждого зуба', 'Привязка лечения и услуги к зубу'] },
      { icon: 'clipboard', title: 'Планы лечения', plan: 'Basic', points: ['Поэтапный план и цена', 'Выполнение этапов отслеживается', 'Оплата и остаток по плану', 'Чтобы понятно объяснить пациенту'] },
      { icon: 'implant', title: 'Импланты', plan: 'Pro', points: ['Отдельный раздел имплантов', 'Схема челюсти с номерами FDI', 'Клинический паспорт: система, лот, torque, ISQ', 'PDF-паспорт импланта'] },
      { icon: 'grid', title: 'Сетка записей', plan: 'Basic', points: ['Дневная сетка по врачам', 'Сегодняшняя очередь — у кресла', 'Быстрое добавление записи и статус подтверждения', 'Удобно на телефоне и компьютере'] },
      { icon: 'wallet', title: 'Оплаты и долги', plan: 'Basic', points: ['Наличные, карта, перевод', 'Список должников и остаток', 'Распределение по плану и услуге', 'Прайс услуг'] },
      { icon: 'send', title: 'Напоминания в Telegram', points: ['Подтверждение за 2 часа до приёма', 'Утреннее напоминание о сегодняшнем приёме в 07:00', 'Система повторного вызова (recall)', 'Настройки SMS и отправленные сообщения'] },
      { icon: 'staff', title: 'Сотрудники, зарплата, расходы', plan: 'Pro', points: ['Список врачей и сотрудников', 'Расчёт зарплаты (по доле)', 'Учёт расходов клиники', 'Работы с лабораторией / техниками'] },
      { icon: 'package', title: 'Склад и отчёты', plan: 'Pro', points: ['Склад материалов и остатки', 'Отчёты по доходам и расходам', 'Статистика пришедших / не пришедших', 'Дашборд: показатели за сегодня'] },
      { icon: 'leads', title: 'Лиды, неявки, наблюдение', plan: 'Pro', points: ['Воронка новых обращений (лиды)', 'Список не пришедших пациентов', 'Наблюдение за лечением', 'Напоминания вернуть пациента'] },
      { icon: 'target', title: 'Маркетинг и «Мои кейсы»', plan: 'Pro', points: ['Раздел маркетинга', 'Портфолио результатов лечения (кейсы)', 'Публичная страница клиники', 'Ссылки Telegram / Instagram'] },
      { icon: 'key', title: 'Права доступа', plan: 'Pro', points: ['Доступ сотрудника по страницам', 'Отдельный ограниченный вход для врача', 'Роли администратора и врача', 'Данные только в рамках вашей клиники'] },
      { icon: 'file', title: 'Рентген, согласие, подпись', plan: 'Basic', points: ['Загрузка и просмотр рентгенов пациента', 'Форма согласия и электронная подпись', 'Фото лечения (кейсы)', 'Всё в карте пациента'] },
    ],
    extras: [
      'Работает на телефоне, планшете и компьютере',
      'Устанавливается как приложение (PWA)',
      'Узбекский, русский и английский языки',
      'Хранится в облаке — вход из нужного места',
    ],
  },
  SHOWCASE: {
    eyebrow: 'Внутри приложения',
    title: 'Вот как это выглядит',
    text: 'Понятный, чистый интерфейс: и врач, и администратор могут работать с первого дня.',
    note: 'Экраны ниже показаны на примерных данных.',
  },
  STEPS: {
    eyebrow: 'Как это работает',
    title: 'Запуск за 3 шага',
    items: [
      { icon: 'rocket', title: 'Зарегистрируйтесь', text: `Название клиники, ID, логин и пароль — несколько минут. Бесплатный пробный период на ${TRIAL_DAYS} дней начинается сразу.` },
      { icon: 'sliders', title: 'Настройте клинику', text: 'Введите цены услуг, добавьте врачей и сотрудников, внесите пациентов.' },
      { icon: 'check', title: 'Начните работу', text: 'Принимайте пациентов, записывайте в зубную карту, фиксируйте оплату — напоминания уходят сами.' },
    ],
  },
  BENEFITS: {
    eyebrow: 'Что вы получаете',
    title: 'Результат — порядок, время и контроль',
    text: 'Это не цифры, а польза от реальных возможностей приложения.',
    items: [
      { icon: 'clock', title: 'Экономия времени', text: 'Вместо поиска карты, повторной записи и звонков — одно нажатие.' },
      { icon: 'coins', title: 'Деньги под контролем', text: 'Оплаты и долги точные, касса и отчёты всегда сходятся.' },
      { icon: 'heart', title: 'Пациент возвращается', text: 'Напоминание, план лечения и порядок вызывают доверие.' },
      { icon: 'shield', title: 'Команда в порядке', text: 'Каждый видит свою задачу: права доступа задаются по сотруднику.' },
    ],
  },
  FAQ: {
    eyebrow: 'FAQ',
    title: 'Частые вопросы',
    items: [
      { q: `Как работает бесплатный пробный период на ${TRIAL_DAYS} дней?`, a: `Нажмите «Регистрация», введите название клиники, ID, логин и пароль — вы войдёте в систему и сможете пользоваться ею ${TRIAL_DAYS} дней. Банковская карта не нужна. Пробный период открывается на выбранном тарифе.` },
      { q: 'Что будет после окончания пробного периода?', a: 'Чтобы продолжить, выберите тариф и оплатите. Пока оплаты нет, вход закрыт и показывается окно для связи по оплате.' },
      { q: 'Работает ли на телефоне?', a: 'Да. EvroDent работает в браузере и устанавливается на телефон или планшет как приложение. Интерфейс адаптирован под маленький экран.' },
      { q: 'Как работает напоминание в Telegram?', a: 'После подключения пациента к Telegram-боту за 2 часа до приёма уходит подтверждение, а в 07:00 — напоминание о сегодняшнем визите. Неявки становятся реже.' },
      { q: 'Можно ли перенести данные из старой тетради или системы?', a: 'На тарифе Premium мы бесплатно переносим данные из старой системы. По другим тарифам напишите в Telegram — поможем.' },
      { q: 'Могут ли работать несколько врачей и сотрудников?', a: 'Да. На тарифе Pro для клиники на 2–5 кресел есть сотрудники, зарплата и отдельный ограниченный вход для врача. Для крупных клиник и филиалов — тариф Premium.' },
      { q: 'Как проходит оплата?', a: 'Ежемесячно или ежегодно. При годовой оплате 2 месяца бесплатно (цена 10 месяцев). Сейчас оплата согласуется с нами через Telegram или по телефону.' },
      { q: 'Можно ли позже сменить тариф?', a: 'Да, по мере роста клиники можно перейти с Basic на Pro или Premium — свяжитесь с нами.' },
    ],
  },
  FINAL_CTA: {
    title: 'Наведите порядок в клинике уже сегодня',
    text: `Попробуйте ${TRIAL_DAYS} дней бесплатно: работа без тетради, Excel и бумажных напоминаний.`,
    primary: `Начать бесплатно на ${TRIAL_DAYS} дней`,
    secondary: 'Задать вопрос в Telegram',
  },
};

const EN = {
  NAV_LINKS: [
    { id: 'imkoniyatlar', label: 'Features' },
    { id: 'tariflar', label: 'Pricing' },
    { id: 'faq', label: 'FAQ' },
  ],
  HERO: {
    badge: 'CRM for dental clinics',
    titleLead: 'Leave the paper notebook behind —',
    titleAccent: 'your clinic in one place, under control',
    text: 'Patients, FDI tooth chart, treatment plans, appointment grid, payments, and debts — all on your phone and computer. Patients get an automatic Telegram reminder.',
    primaryCta: `Start free for ${TRIAL_DAYS} days`,
    secondaryCta: 'See features',
    perks: ['No credit card required', 'Works fully on a phone', 'Uzbek, Russian, and English'],
  },
  QUICK_FACTS: [
    { icon: 'tooth', title: 'FDI tooth chart', text: 'Permanent and primary teeth' },
    { icon: 'send', title: 'Telegram reminders', text: 'Patients do not miss the visit' },
    { icon: 'wallet', title: 'Debt control', text: 'No sum goes missing' },
    { icon: 'staff', title: 'Staff and payroll', text: 'Calculation is automatic' },
  ],
  PROBLEMS: {
    eyebrow: 'Familiar situations?',
    title: 'Problems every dentist runs into',
    text: 'Running a clinic with a notebook, Excel, and phone reminders is costly. EvroDent solves each of these.',
    items: [
      { icon: 'book', pain: 'Paper charts and cards', detail: 'The patient card gets lost, search takes time, and treatment history is hard to find.', fix: 'Every patient is in the database: name, phone, history, X-ray — in one search.' },
      { icon: 'coins', pain: 'Debts disappear', detail: 'Who owes what lives in memory or a notebook. If you do not remind them, the money does not come back.', fix: 'The debtor list and each patient’s balance stay in view.' },
      { icon: 'userx', pain: 'Patients miss visits', detail: 'The chair sits empty, time and revenue are lost, and the daily plan breaks.', fix: 'Automatic Telegram reminders, a no-show list, and recall.' },
      { icon: 'tags', pain: 'Prices get mixed up', detail: 'Each doctor quotes a different price, and the patient is confused.', fix: 'One service price list — the plan and payment are calculated from it.' },
      { icon: 'tooth', pain: 'Tooth chart and treatment plan', detail: 'Which tooth was treated and what comes next gets lost on paper.', fix: 'FDI tooth chart, tooth history, and step-by-step treatment plans.' },
      { icon: 'wallet', pain: 'Payments without control', detail: 'How much is in the till and who paid what — the month-end numbers do not match.', fix: 'Cash, card, and transfer payments are recorded by patient and plan.' },
    ],
  },
  FEATURES: {
    eyebrow: 'Features',
    title: 'Everything your clinic needs',
    text: 'Every section below is already in EvroDent — no separate program to install.',
    items: [
      { icon: 'users', title: 'Patient database', plan: 'Basic', points: ['Patient card: phone, address, notes', 'Fast search and Excel export', 'Treatment and payment history in one place', 'Link a Telegram profile'] },
      { icon: 'tooth', title: 'Tooth chart (FDI)', plan: 'Basic', points: ['Adult teeth with FDI numbers', 'Primary teeth appear automatically by age', 'History and status of each tooth', 'Attach treatment and services to a tooth'] },
      { icon: 'clipboard', title: 'Treatment plans', plan: 'Basic', points: ['Step-by-step plan and price', 'Stage completion is tracked', 'Payment and balance by plan', 'Clear explanation for the patient'] },
      { icon: 'implant', title: 'Implants', plan: 'Pro', points: ['Separate implants section', 'Jaw chart with FDI numbers', 'Clinical passport: system, lot, torque, ISQ', 'PDF implant passport'] },
      { icon: 'grid', title: 'Appointment grid', plan: 'Basic', points: ['Daily grid by doctor', 'Today’s queue — next to the chair', 'Quick booking and confirmation status', 'Comfortable on phone and computer'] },
      { icon: 'wallet', title: 'Payments and debts', plan: 'Basic', points: ['Cash, card, and transfer payments', 'Debtor list and balance', 'Split by plan and service', 'Service price list'] },
      { icon: 'send', title: 'Telegram reminders', points: ['Confirmation 2 hours before the visit', 'Morning reminder of today’s visit at 07:00', 'Recall system', 'SMS settings and sent messages'] },
      { icon: 'staff', title: 'Staff, payroll, expenses', plan: 'Pro', points: ['Doctor and staff list', 'Payroll calculation (by share)', 'Clinic expense tracking', 'Lab / technician jobs'] },
      { icon: 'package', title: 'Inventory and reports', plan: 'Pro', points: ['Material stock and balances', 'Income and expense reports', 'Arrived / missed patient stats', 'Dashboard: today’s figures'] },
      { icon: 'leads', title: 'Leads, no-shows, follow-up', plan: 'Pro', points: ['New inquiry (lead) funnel', 'List of patients who did not come', 'Treatment follow-up', 'Reminders to bring the patient back'] },
      { icon: 'target', title: 'Marketing and “My cases”', plan: 'Pro', points: ['Marketing section', 'Treatment result portfolio (cases)', 'Public clinic page', 'Telegram / Instagram links'] },
      { icon: 'key', title: 'Access rights', plan: 'Pro', points: ['Page access per staff member', 'Separate limited login for a doctor', 'Admin and doctor roles', 'Data stays within your clinic'] },
      { icon: 'file', title: 'X-ray, consent, signature', plan: 'Basic', points: ['Upload and view patient X-rays', 'Consent form and electronic signature', 'Treatment photos (cases)', 'Everything on the patient card'] },
    ],
    extras: [
      'Works on phone, tablet, and computer',
      'Installs like an app (PWA)',
      'Uzbek, Russian, and English',
      'Stored in the cloud — sign in from where you need',
    ],
  },
  SHOWCASE: {
    eyebrow: 'Inside the app',
    title: 'This is how it looks',
    text: 'A clear, clean interface: both the doctor and the administrator can work from day one.',
    note: 'The screens below use sample data.',
  },
  STEPS: {
    eyebrow: 'How it works',
    title: 'Get started in 3 steps',
    items: [
      { icon: 'rocket', title: 'Register', text: `Clinic name, ID, login, and password — a few minutes. The ${TRIAL_DAYS}-day free trial starts immediately.` },
      { icon: 'sliders', title: 'Set up the clinic', text: 'Enter service prices, add doctors and staff, and enter your patients.' },
      { icon: 'check', title: 'Start working', text: 'Book visits, write on the tooth chart, record payment — reminders go out on their own.' },
    ],
  },
  BENEFITS: {
    eyebrow: 'What you get',
    title: 'The result is order, time, and control',
    text: 'These are not invented numbers — they are the practical benefits of the product.',
    items: [
      { icon: 'clock', title: 'Time saved', text: 'Instead of searching a card, rewriting, and calling — one tap.' },
      { icon: 'coins', title: 'Money under control', text: 'Payments and debts are exact, and the till matches the reports.' },
      { icon: 'heart', title: 'Patients return', text: 'Reminders, a treatment plan, and orderly care build trust.' },
      { icon: 'shield', title: 'The team stays organized', text: 'Each person sees their own work: access is set per staff member.' },
    ],
  },
  FAQ: {
    eyebrow: 'FAQ',
    title: 'Frequently asked questions',
    items: [
      { q: `How does the ${TRIAL_DAYS}-day free trial work?`, a: `Tap Register, enter the clinic name, ID, login, and password — you enter the system and can try it for ${TRIAL_DAYS} days. No credit card is required. The trial opens on the selected plan.` },
      { q: 'What happens when the trial ends?', a: 'To continue, choose a plan and pay. Until payment, access is closed and a contact window for payment is shown.' },
      { q: 'Does it work on a phone?', a: 'Yes. EvroDent runs in the browser and installs on a phone or tablet like an app. The interface is adapted for small screens.' },
      { q: 'How does the Telegram reminder work?', a: 'After the patient connects to the Telegram bot, a confirmation is sent 2 hours before the visit, and a reminder of today’s visit goes out at 07:00. Missed visits become less frequent.' },
      { q: 'Can data be moved from an old notebook or system?', a: 'On the Premium plan we migrate data from the old system free of charge. For other plans, write on Telegram — we will help.' },
      { q: 'Can several doctors and staff work in it?', a: 'Yes. The Pro plan for a 2–5 chair clinic includes staff, payroll, and a separate limited login for a doctor. Larger clinics and branches use Premium.' },
      { q: 'How is payment made?', a: 'Monthly or yearly. Yearly payment includes 2 months free (the price of 10 months). Payment is currently arranged with us on Telegram or by phone.' },
      { q: 'Can I change the plan later?', a: 'Yes. As the clinic grows you can move from Basic to Pro or Premium — contact us.' },
    ],
  },
  FINAL_CTA: {
    title: 'Bring order to your clinic today',
    text: `Try it free for ${TRIAL_DAYS} days: work without a notebook, Excel, or paper reminders.`,
    primary: `Start free for ${TRIAL_DAYS} days`,
    secondary: 'Ask a question on Telegram',
  },
};

const BY_LANG = { uz: UZ, ru: RU, en: EN };

export function getLandingCopy(language = 'uz') {
  return BY_LANG[language] || UZ;
}

const PRICING = {
  uz: {
    titleLead: 'Klinikangiz uchun',
    titleAccent: "to'g'ri tarif",
    trialBadge: `${TRIAL_DAYS} kunlik bepul sinov`,
    annualBadge: 'Yillik to\'lovda 2 oy bepul',
    cta: "Bepul sinab ko'ring",
    currency: "so'm / oyiga",
    popular: 'Eng ommabop',
    yearly: (amount) => `Yillik to'lovda: ${amount} so'm (10 oy narxi)`,
    start: `${TRIAL_DAYS} kun bepul boshlash`,
    buy: 'Sotib olish',
    note: `Narxlar so'mda, oyiga. Tarifni tanlang — ${TRIAL_DAYS} kunlik bepul sinov darrov boshlanadi, to'lov esa Telegram yoki telefon orqali kelishiladi.`,
    plans: {
      basic: {
        tagline: 'Yakka shifokor yoki kichik kabinet uchun.',
        featuresIntro: null,
        features: [
          'Bugungi navbat va uchrashuvlar kalendari',
          'Bemorlar bazasi va FDI tish kartasi (sut tishlari avtomatik)',
          'Tish tarixi, rentgen/RVG yuklash, rozilik shakllari',
          'Davolash rejalari va bosqichlari',
          "To'lovlar (naqd, karta, o'tkazma) va qarzlar nazorati",
          "Xizmatlar narxlari ro'yxati",
          "Telefonda to'liq ishlaydi",
        ],
      },
      pro: {
        tagline: '2–5 stomatologik kreslolik klinikalar uchun.',
        featuresIntro: "Basic'dagi hamma narsa",
        features: [
          "Implantlar bo'limi va PDF implant pasporti",
          'Xodimlar, ish haqi va xarajatlar hisobi',
          'Ombor va hisobotlar',
          'Lidlar, kelmay qolgan bemorlar va davolanishni kuzatish',
          'Marketing va "Mening keyslarim" (portfolio)',
          'Shifokor uchun alohida cheklangan kirish',
        ],
      },
      premium: {
        tagline: 'Katta klinikalar va filiallar uchun.',
        featuresIntro: "Pro'dagi hamma narsa",
        features: [
          "Shaxsiy menejer va ustuvor qo'llab-quvvatlash",
          "Eski tizimdan ma'lumotni bepul ko'chirish",
          "Xodimlarni joyida o'qitish",
          'Klinikaga moslashtirish',
        ],
      },
    },
  },
  ru: {
    titleLead: 'Для вашей клиники',
    titleAccent: 'подходящий тариф',
    trialBadge: `${TRIAL_DAYS} дней бесплатного пробного периода`,
    annualBadge: 'При годовой оплате 2 месяца бесплатно',
    cta: 'Попробовать бесплатно',
    currency: 'сум / месяц',
    popular: 'Самый популярный',
    yearly: (amount) => `При годовой оплате: ${amount} сум (цена 10 месяцев)`,
    start: `Начать бесплатно на ${TRIAL_DAYS} дней`,
    buy: 'Купить',
    note: `Цены в сумах, за месяц. Выберите тариф — ${TRIAL_DAYS}-дневный пробный период начинается сразу, оплата согласуется в Telegram или по телефону.`,
    plans: {
      basic: {
        tagline: 'Для одного врача или небольшого кабинета.',
        featuresIntro: null,
        features: [
          'Сегодняшняя очередь и календарь записей',
          'База пациентов и зубная карта FDI (молочные зубы автоматически)',
          'История зуба, загрузка рентгена/RVG, формы согласия',
          'Планы лечения и этапы',
          'Оплаты (наличные, карта, перевод) и контроль долгов',
          'Прайс услуг',
          'Полностью работает на телефоне',
        ],
      },
      pro: {
        tagline: 'Для клиник на 2–5 стоматологических кресел.',
        featuresIntro: 'Всё из Basic',
        features: [
          'Раздел имплантов и PDF-паспорт импланта',
          'Сотрудники, зарплата и учёт расходов',
          'Склад и отчёты',
          'Лиды, не пришедшие пациенты и наблюдение за лечением',
          'Маркетинг и «Мои кейсы» (портфолио)',
          'Отдельный ограниченный вход для врача',
        ],
      },
      premium: {
        tagline: 'Для крупных клиник и филиалов.',
        featuresIntro: 'Всё из Pro',
        features: [
          'Персональный менеджер и приоритетная поддержка',
          'Бесплатный перенос данных из старой системы',
          'Обучение сотрудников на месте',
          'Настройка под клинику',
        ],
      },
    },
  },
  en: {
    titleLead: 'For your clinic',
    titleAccent: 'the right plan',
    trialBadge: `${TRIAL_DAYS}-day free trial`,
    annualBadge: '2 months free with yearly payment',
    cta: 'Try for free',
    currency: 'UZS / month',
    popular: 'Most popular',
    yearly: (amount) => `Yearly payment: ${amount} UZS (price of 10 months)`,
    start: `Start free for ${TRIAL_DAYS} days`,
    buy: 'Buy',
    note: `Prices are in UZS per month. Choose a plan — the ${TRIAL_DAYS}-day free trial starts immediately, and payment is arranged on Telegram or by phone.`,
    plans: {
      basic: {
        tagline: 'For a solo doctor or a small cabinet.',
        featuresIntro: null,
        features: [
          'Today’s queue and appointment calendar',
          'Patient database and FDI tooth chart (primary teeth automatic)',
          'Tooth history, X-ray/RVG upload, consent forms',
          'Treatment plans and stages',
          'Payments (cash, card, transfer) and debt control',
          'Service price list',
          'Works fully on a phone',
        ],
      },
      pro: {
        tagline: 'For clinics with 2–5 dental chairs.',
        featuresIntro: 'Everything in Basic',
        features: [
          'Implants section and PDF implant passport',
          'Staff, payroll, and expense tracking',
          'Inventory and reports',
          'Leads, missed patients, and treatment follow-up',
          'Marketing and “My cases” (portfolio)',
          'Separate limited login for a doctor',
        ],
      },
      premium: {
        tagline: 'For large clinics and branches.',
        featuresIntro: 'Everything in Pro',
        features: [
          'Personal manager and priority support',
          'Free data migration from the old system',
          'On-site staff training',
          'Clinic-specific setup',
        ],
      },
    },
  },
};

export function getLandingPricing(language = 'uz') {
  return PRICING[language] || PRICING.uz;
}
