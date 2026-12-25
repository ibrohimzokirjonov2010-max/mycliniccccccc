const MANIFEST = {
  uz: {
    name: 'EvroDent — Dental CRM',
    description: "Zamonaviy stomatologik klinika boshqaruv tizimi — bemorlar, to'lovlar va davolash rejalari",
    shortcuts: [
      { name: 'Bemorlar', short_name: 'Bemorlar', description: "Bemorlar ro'yxati" },
      { name: 'Uchrashuvlar', short_name: 'Uchrashuvlar', description: 'Bugungi uchrashuvlar' },
      { name: "To'lovlar", short_name: "To'lovlar", description: 'Moliyaviy hisobot' },
    ],
  },
  ru: {
    name: 'EvroDent — Dental CRM',
    description: 'Система управления стоматологической клиникой — пациенты, оплаты и планы лечения',
    shortcuts: [
      { name: 'Пациенты', short_name: 'Пациенты', description: 'Список пациентов' },
      { name: 'Записи', short_name: 'Записи', description: 'Записи на сегодня' },
      { name: 'Оплаты', short_name: 'Оплаты', description: 'Финансовый отчёт' },
    ],
  },
  en: {
    name: 'EvroDent — Dental CRM',
    description: 'Dental clinic management — patients, payments, and treatment plans',
    shortcuts: [
      { name: 'Patients', short_name: 'Patients', description: 'Patient list' },
      { name: 'Appointments', short_name: 'Appointments', description: "Today's appointments" },
      { name: 'Payments', short_name: 'Payments', description: 'Financial report' },
    ],
  },
};

export function pwaCopy(language = 'uz') {
  return MANIFEST[language] || MANIFEST.uz;
}

export async function applyPwaLocale(language = 'uz') {
  if (typeof document === 'undefined') return;
  const copy = pwaCopy(language);
  document.documentElement.lang = language === 'ru' || language === 'en' ? language : 'uz';
  const link = document.querySelector('link[rel="manifest"]');
  if (!link) return;
  try {
    const response = await fetch('/manifest.json');
    if (!response.ok) return;
    const manifest = await response.json();
    manifest.name = copy.name;
    manifest.description = copy.description;
    manifest.lang = language === 'ru' || language === 'en' ? language : 'uz';
    manifest.shortcuts = (manifest.shortcuts || []).map((shortcut, index) => ({
      ...shortcut,
      ...(copy.shortcuts[index] || {}),
    }));
    const blob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' });
    const previous = link.getAttribute('href');
    if (previous && previous.startsWith('blob:')) URL.revokeObjectURL(previous);
    link.setAttribute('href', URL.createObjectURL(blob));
  } catch {
    // The static Uzbek manifest remains if the localized copy cannot be built.
  }
}
