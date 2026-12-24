/** Settings tabs. Logout is a footer action, never a tab. */

export const SETTINGS_TAB_ORDER = [
  'general',
  'profile',
  'staff',
  'public-page',
  'notifications',
  'website-integration',
  'branches',
  'obuna',
  'language',
];

export const SETTINGS_TAB_LABELS = {
  general: "Klinika ma'lumotlari va ish vaqti",
  profile: 'Profil va xavfsizlik',
  staff: 'Xodimlar va kirish huquqlari',
  'public-page': 'Klinika sahifasi',
  notifications: 'Bildirishnomalar va SMS',
  'website-integration': "Sayt bilan bog'lash",
  branches: 'Filiallar',
  obuna: 'Obuna va tariflar',
  language: 'Til sozlamalari',
};

/** First visible settings tab. Admins land on clinic info; everyone else on profile. */
export function firstSettingsTab(isAdmin) {
  return isAdmin ? 'general' : 'profile';
}

export function visibleSettingsTabs({ isAdmin = false, manageSubscription = false } = {}) {
  return SETTINGS_TAB_ORDER.filter((id) => {
    if (id === 'profile' || id === 'language') return true;
    if (id === 'obuna') return Boolean(manageSubscription);
    return Boolean(isAdmin);
  });
}
