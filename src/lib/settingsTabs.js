/** First visible settings tab. Admin sees website integration first; everyone else sees profile. */
export function firstSettingsTab(isAdmin) {
  return isAdmin ? 'website-integration' : 'profile';
}
