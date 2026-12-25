/** Settings tabs. Logout is a footer action, never a tab. */
import { translate } from '../i18n/translate.js';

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

export const SETTINGS_TAB_LABEL_KEYS = {
  general: 'settings.tabs.clinicSettings',
  profile: 'settings.tabs.myProfile',
  staff: 'settings.tabs.staff',
  'public-page': 'settings.tabs.publicPage',
  notifications: 'settings.tabs.notifications',
  'website-integration': 'settings.tabs.websiteIntegration',
  branches: 'settings.tabs.branches',
  obuna: 'settings.tabs.subscription',
  language: 'settings.tabs.language',
};

export function settingsTabLabel(id, language) {
  const key = SETTINGS_TAB_LABEL_KEYS[id];
  return key ? translate(key, undefined, language) : id;
}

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
