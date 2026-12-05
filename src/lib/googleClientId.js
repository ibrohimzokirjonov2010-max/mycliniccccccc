/**
 * Google OAuth Web client id. It is public (it is sent to the browser and is the `aud`
 * of every ID token), so it is safe to commit. Env vars override it per environment.
 * No client secret is used: the server verifies ID tokens against Google's public keys.
 */
export const DEFAULT_GOOGLE_CLIENT_ID = '649845285980-l87gackmq809haeq9g77kmiv035vhhdt.apps.googleusercontent.com';

export function resolveGoogleClientId(value) {
  const id = String(value || '').trim();
  return id || DEFAULT_GOOGLE_CLIENT_ID;
}
