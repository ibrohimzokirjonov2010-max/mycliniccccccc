import { useEffect, useRef, useState } from 'react';
import { resolveGoogleClientId } from '@/lib/googleClientId';
import {
  GOOGLE_STATE_KEY,
  buildGoogleIdTokenUrl,
  googleRedirectUri,
  prefersSameWindowGoogle,
  readStandaloneFlags,
} from '@/lib/googleStart';
import {
  GOOGLE_UNAVAILABLE,
  GSI_IFRAME_TIMEOUT_MS,
  GSI_SCRIPT_SRC,
  GSI_SCRIPT_TIMEOUT_MS,
  ensureGoogleNonce,
  findGsiScript,
  googleButtonClickPlan,
  gsiButtonLooksReady,
  initializeGoogleIdentity,
  setGoogleCredentialHandler,
  setGoogleIntent,
} from '@/lib/googleGsi';
import { GoogleMark } from './ui';
import { useTranslation } from '@/i18n/LanguageContext';

function wait(ms) {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}

function loadGsiScript(doc = document) {
  if (typeof window !== 'undefined' && window.google?.accounts?.id) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    const timer = setTimeout(() => finish(!!window.google?.accounts?.id), GSI_SCRIPT_TIMEOUT_MS);
    const existing = findGsiScript(doc);
    const script = existing || doc.createElement('script');
    const onLoad = () => {
      clearTimeout(timer);
      finish(!!window.google?.accounts?.id);
    };
    const onError = () => {
      clearTimeout(timer);
      finish(false);
    };
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);
    if (!existing) {
      script.src = GSI_SCRIPT_SRC;
      script.async = true;
      doc.head.appendChild(script);
    } else if (window.google?.accounts?.id) {
      clearTimeout(timer);
      finish(true);
    }
  });
}

async function waitForGsiButton(host, timeoutMs = GSI_IFRAME_TIMEOUT_MS) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (gsiButtonLooksReady(host)) return true;
    await wait(80);
  }
  return gsiButtonLooksReady(host);
}

export default function GoogleContinue({
  disabled = false,
  needsRole = false,
  intent = 'login',
  onCredential,
  onError,
  onNeedRole,
}) {
  const { t } = useTranslation();
  const host = useRef(null);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  const onNeedRoleRef = useRef(onNeedRole);
  const intentRef = useRef(intent);
  onCredentialRef.current = onCredential;
  onErrorRef.current = onError;
  onNeedRoleRef.current = onNeedRole;
  intentRef.current = intent;
  const sameWindow = prefersSameWindowGoogle(readStandaloneFlags(typeof window === 'undefined' ? null : window));
  const [gsiStatus, setGsiStatus] = useState(sameWindow ? 'redirect' : 'loading');
  const [message, setMessage] = useState('');

  const reportFailure = (text = GOOGLE_UNAVAILABLE) => {
    setMessage(text);
    onErrorRef.current?.(text);
  };

  const startRedirect = () => {
    if (disabled || needsRole) return false;
    const clientId = resolveGoogleClientId(import.meta.env.VITE_GOOGLE_CLIENT_ID);
    if (!clientId) {
      reportFailure();
      return false;
    }
    const value = ensureGoogleNonce(sessionStorage, { replace: true });
    try { sessionStorage.setItem(GOOGLE_STATE_KEY, intentRef.current); } catch { /* the return is rejected if the nonce is missing */ }
    window.location.assign(buildGoogleIdTokenUrl({
      clientId,
      redirectUri: googleRedirectUri(window.location.origin),
      nonce: value,
      state: intentRef.current,
    }));
    return true;
  };

  useEffect(() => {
    setGoogleIntent(intent);
  }, [intent]);

  useEffect(() => {
    const handler = (response, meta) => {
      if (!response?.credential) {
        reportFailure();
        return;
      }
      setMessage('');
      onCredentialRef.current?.({
        credential: response.credential,
        nonce: meta?.nonce,
        intent: meta?.intent || intentRef.current,
      });
    };
    setGoogleCredentialHandler(handler);
    return () => { /* keep the latest mounted handler; a remount replaces it */ };
  }, []);

  useEffect(() => {
    if (disabled || needsRole || sameWindow || !intent) {
      setGsiStatus(sameWindow ? 'redirect' : 'idle');
      return undefined;
    }
    const clientId = resolveGoogleClientId(import.meta.env.VITE_GOOGLE_CLIENT_ID);
    if (!clientId || !host.current) {
      setGsiStatus('failed');
      setMessage(GOOGLE_UNAVAILABLE);
      return undefined;
    }
    const nonce = ensureGoogleNonce(sessionStorage);
    let cancelled = false;
    setGsiStatus('loading');
    const mount = async () => {
      const loaded = window.google?.accounts?.id ? true : await loadGsiScript();
      if (cancelled) return;
      if (!loaded || !window.google?.accounts?.id || !host.current) {
        setGsiStatus('failed');
        setMessage(GOOGLE_UNAVAILABLE);
        return;
      }
      initializeGoogleIdentity({ google: window.google, clientId, nonce });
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
      const ready = await waitForGsiButton(host.current);
      if (cancelled) return;
      setGsiStatus(ready ? 'ready' : 'failed');
      if (!ready) setMessage(GOOGLE_UNAVAILABLE);
    };
    mount();
    return () => { cancelled = true; };
  }, [disabled, needsRole, sameWindow, intent]);

  const onFaceClick = () => {
    const plan = googleButtonClickPlan({ disabled, needsRole, sameWindow, gsiStatus });
    if (plan.action === 'ignore') return;
    if (plan.action === 'need-role') {
      onNeedRoleRef.current?.();
      return;
    }
    setMessage('');
    if (!startRedirect()) reportFailure();
  };

  const showOverlay = !sameWindow && !disabled && !needsRole && gsiStatus !== 'failed';
  const muted = disabled || needsRole;

  return (
    <div className="ev3-google-wrap">
      <div className={`ev3-google${muted ? ' dis' : ''}${needsRole ? ' need-role' : ''}`}>
        <button
          type="button"
          className="ev3-google-face"
          disabled={disabled}
          aria-busy={gsiStatus === 'loading'}
          onClick={onFaceClick}
        >
          <GoogleMark /> {t('signup.google')}
        </button>
        {showOverlay ? <div ref={host} className="ev3-google-hit ev3-google-host" /> : null}
      </div>
      {message ? <p className="ev3-err" role="alert">{message}</p> : null}
    </div>
  );
}
