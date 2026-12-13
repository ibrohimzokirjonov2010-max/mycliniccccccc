import { useEffect, useRef } from 'react';
import { resolveGoogleClientId } from '@/lib/googleClientId';
import {
  GOOGLE_NONCE_KEY,
  GOOGLE_STATE_KEY,
  buildGoogleIdTokenUrl,
  googleRedirectUri,
  prefersSameWindowGoogle,
  readStandaloneFlags,
} from '@/lib/googleStart';
import { GoogleMark } from './ui';

function nonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export default function GoogleContinue({ disabled = false, intent = 'login', onCredential, onError }) {
  const host = useRef(null);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  onCredentialRef.current = onCredential;
  onErrorRef.current = onError;
  const sameWindow = prefersSameWindowGoogle(readStandaloneFlags(typeof window === 'undefined' ? null : window));

  const startRedirect = () => {
    if (disabled) return;
    const value = nonce();
    const clientId = resolveGoogleClientId(import.meta.env.VITE_GOOGLE_CLIENT_ID);
    try {
      sessionStorage.setItem(GOOGLE_NONCE_KEY, value);
      sessionStorage.setItem(GOOGLE_STATE_KEY, intent);
    } catch { /* the return is rejected if the nonce is missing */ }
    window.location.assign(buildGoogleIdTokenUrl({
      clientId,
      redirectUri: googleRedirectUri(window.location.origin),
      nonce: value,
      state: intent,
    }));
  };

  useEffect(() => {
    if (disabled || sameWindow) return undefined;
    const clientId = resolveGoogleClientId(import.meta.env.VITE_GOOGLE_CLIENT_ID);
    if (!clientId || !host.current) return undefined;
    const value = nonce();
    try { sessionStorage.setItem(GOOGLE_NONCE_KEY, value); } catch { /* ignore */ }
    let cancelled = false;
    const mount = () => {
      if (cancelled || !window.google?.accounts?.id || !host.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        nonce: value,
        callback: (response) => {
          if (!response?.credential) {
            onErrorRef.current?.();
            return;
          }
          onCredentialRef.current?.({ credential: response.credential, nonce: value, intent });
        },
      });
      host.current.innerHTML = '';
      const width = Math.max(180, host.current.clientWidth || host.current.parentElement?.clientWidth || 320);
      window.google.accounts.id.renderButton(host.current, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width,
        locale: 'uz',
      });
    };
    if (window.google?.accounts?.id) {
      mount();
      return () => { cancelled = true; };
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client?hl=uz';
    script.async = true;
    script.onload = mount;
    script.onerror = () => { /* a click on the fallback button reports the failure */ };
    document.head.appendChild(script);
    return () => { cancelled = true; };
  }, [disabled, sameWindow, intent]);

  return (
    <div className={`ev3-google${disabled ? ' dis' : ''}`}>
      <GoogleMark /> Google bilan davom etish
      {sameWindow ? (
        <button type="button" className="ev3-google-hit" disabled={disabled} aria-label="Google bilan davom etish" onClick={startRedirect} />
      ) : (
        <>
          <button type="button" className="ev3-google-hit" disabled={disabled} aria-label="Google bilan davom etish" onClick={() => onErrorRef.current?.()} />
          <div ref={host} className="ev3-google-hit ev3-google-host" />
        </>
      )}
    </div>
  );
}
