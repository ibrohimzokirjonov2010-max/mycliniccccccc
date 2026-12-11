import { useEffect, useRef, useState } from 'react';
import { crmAuthApi } from '@/api/supabaseClient';
import { useTranslation } from '@/i18n/LanguageContext';
import { resolveGoogleClientId } from '@/lib/googleClientId';

const CLIENT_ID = resolveGoogleClientId(import.meta.env.VITE_GOOGLE_CLIENT_ID);
const PENDING_KEY = 'shifo_google_pending';

function nonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function readGooglePending() {
  try { return JSON.parse(sessionStorage.getItem(PENDING_KEY) || 'null'); } catch { return null; }
}

export function clearGooglePending() {
  sessionStorage.removeItem(PENDING_KEY);
}

export default function GoogleAuthButton({ mode = 'signin', onLinked, onComplete }) {
  const { t, language } = useTranslation();
  const hl = language === 'ru' ? 'ru' : language === 'en' ? 'en' : 'uz';
  const host = useRef(null);
  const [failed, setFailed] = useState('');
  const label = mode === 'signup'
    ? t('login.googleSignUp', "Google orqali ro'yxatdan o'tish")
    : t('login.googleSignIn', 'Google orqali kirish');

  useEffect(() => {
    if (!CLIENT_ID || !host.current) return undefined;
    const value = nonce();
    sessionStorage.setItem('shifo_google_nonce', value);
    let cancelled = false;
    const mount = () => {
      if (cancelled || !window.google?.accounts?.id || !host.current) return;
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        nonce: value,
        callback: async (response) => {
          setFailed('');
          const result = await crmAuthApi('google-auth', { body: { credential: response.credential, nonce: value } });
          if (result.status === 200 && result.data?.linked) {
            onLinked?.(result.data);
            return;
          }
          if (result.status === 200 && result.data?.proof) {
            const pending = { proof: result.data.proof, profile: result.data.profile || {} };
            sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
            onComplete?.(pending);
            return;
          }
          setFailed(t('login.googleFailed', 'Google orqali kirib bo‘lmadi'));
        },
      });
      host.current.innerHTML = '';
      const available = host.current.parentElement?.clientWidth || 320;
      window.google.accounts.id.renderButton(host.current, {
        theme: 'outline',
        size: 'large',
        text: mode === 'signup' ? 'signup_with' : 'signin_with',
        shape: 'pill',
        width: Math.max(180, Math.min(320, available)),
        locale: hl,
      });
    };
    if (window.google?.accounts?.id) {
      mount();
      return () => { cancelled = true; };
    }
    const script = document.createElement('script');
    script.src = `https://accounts.google.com/gsi/client?hl=${hl}`;
    script.async = true;
    script.onload = mount;
    script.onerror = () => setFailed(t('login.googleFailed', 'Google orqali kirib bo‘lmadi'));
    document.head.appendChild(script);
    return () => { cancelled = true; };
  }, [mode, onComplete, onLinked, t, hl]);

  if (!CLIENT_ID) return null;
  return (
    <div className="space-y-2" data-testid={mode === 'signup' ? 'google-signup' : 'google-signin'}>
      <p className="text-center text-xs font-black text-slate-700">{label}</p>
      <div ref={host} className="flex max-w-full justify-center overflow-hidden" />
      {failed ? <p className="text-center text-[11px] font-bold text-rose-600">{failed}</p> : null}
    </div>
  );
}
