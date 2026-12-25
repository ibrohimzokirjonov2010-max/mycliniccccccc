import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { crmAuthApi, applyServerSession } from '@/api/supabaseClient';
import { base44 } from '@/api/base44Client';
import { applyClinicSession, resolveClinicPlan } from '@/lib/clinicPlan';
import { clinicAccessClosed } from '@/lib/clinicExpiry';
import { consumeLandingHandoff, parseLandingHandoff } from '@/lib/landingHandoff';
import { attachCard, requestCard, verifyCard } from '@/api/cardBindingClient';
import { acceptServerLogin } from '@/lib/acceptServerLogin';
import { LOGIN_TIMEOUT_MS, withTimeout } from '@/lib/authGuard';
import { applyRememberPreference } from '@/lib/sessionPersist';
import { CONSENT_VERSION } from '@/config/cardBinding';
import { useAuth } from '@/lib/AuthContext';
import { useTranslation } from '@/i18n/LanguageContext';
import SignupMetaPixel from '@/components/register/SignupMetaPixel';
import { isV3SignupScreen, moveGoogleOwnerReturnToRegister, reportV3Registration } from '@/lib/metaPixel';
import { slugifyClinicName } from '@/lib/clinicSlug';
import { canonicalPhone } from '@/lib/phoneNumber';
import {
  GOOGLE_FAIL,
  GOOGLE_NONCE_KEY,
  GOOGLE_STATE_KEY,
  STAFF_GOOGLE_NOTE,
  googleIntent,
  googleOutcome,
  parseGoogleReturn,
} from '@/lib/googleStart';
import GoogleContinue from './GoogleContinue';
import { GOOGLE_ROLE_FIRST } from '@/lib/googleGsi';
import { signupRoleControls } from './roleStep';
import { sessionErrorPresentation, sessionStillValid, signupSessionFailure } from './sessionErrors';
import { SIGNUP_TTL_MS } from '@/lib/signupRules';
import { Stage } from './ui';
import {
  CardErrorScreen, CardScreen, CreatedScreen, DoctorScreen, LoginScreen, OrderScreen, OwnerScreen,
  PendingScreen, ResetIdentityScreen, ResetOwnerScreen, ResetStaffScreen, RoleScreen, SmsScreen,
  SplashScreen, SupportScreen, TariffScreen, TrialScreen,
} from './screens';
import {
  loginFailMessage, resetFailMessage, cardNumberError, doctorErrors, expiryError, formatPhone, loginErrors,
  ownerErrors, planById, smsError, trialUntil,
} from './validate';

const REMEMBER_KEY = 'myclinic-crm:remember-login';

function readRemember() {
  try { return JSON.parse(localStorage.getItem(REMEMBER_KEY) || '{}'); } catch { return {}; }
}

function formatCard(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
}

function formatExpiry(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

export default function SignupV3Flow({ initial = 'splash', mock = false }) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { setAuthData } = useAuth();
  const remembered = useMemo(readRemember, []);
  const [screen, setScreen] = useState(initial);
  const [role, setRole] = useState('');
  const [plan, setPlan] = useState('pro');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [lookup, setLookup] = useState('');
  const [token, setToken] = useState('');
  const [tokenExpires, setTokenExpires] = useState(0);
  const [cardToken, setCardToken] = useState('');
  const [proof, setProof] = useState('');
  const [mask, setMask] = useState('');
  const [phoneMask, setPhoneMask] = useState('');
  const [clinicId, setClinicId] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [busy, setBusy] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [handoffBusy, setHandoffBusy] = useState(() => (
    typeof window !== 'undefined' && !!parseLandingHandoff(window.location.hash)
  ));
  const [googleProof, setGoogleProof] = useState('');
  const [notice, setNotice] = useState('');
  const [roleNudge, setRoleNudge] = useState(false);
  const [googleLogin, setGoogleLogin] = useState(null);
  const [login, setLogin] = useState({
    clinicId: remembered.clinicId || '',
    username: remembered.username || '',
    password: '',
    remember: true,
    tip: false,
  });
  const [owner, setOwner] = useState({
    clinicName: '', name: '', phone: '', city: '', username: '', password: '', consent: false,
  });
  const [doctor, setDoctor] = useState({
    clinicId: '', clinicName: '', name: '', phone: '', specialty: '', specialtyOther: '', username: '', password: '', sheet: false, tip: false,
  });
  const [card, setCard] = useState({ card: '', expiry: '' });
  const [orderConsent, setOrderConsent] = useState(false);
  const [reset, setReset] = useState({ who: 'owner', clinicId: '', username: '', password: '' });
  const [support, setSupport] = useState({ topic: '', message: '', sent: false });
  const until = trialUntil();

  useLayoutEffect(() => {
    document.querySelector('.ev3-stage')?.scrollTo?.(0, 0);
    window.scrollTo(0, 0);
  }, [screen]);

  useEffect(() => {
    if (initial !== 'splash') return undefined;
    if (parseGoogleReturn(typeof window === 'undefined' ? '' : window.location.hash)) return undefined;
    if (parseLandingHandoff(typeof window === 'undefined' ? '' : window.location.hash)) return undefined;
    const timer = setTimeout(() => setScreen('login'), 700);
    return () => clearTimeout(timer);
  }, [initial]);

  useEffect(() => {
    if (mock) return undefined;
    if (!parseLandingHandoff(typeof window === 'undefined' ? '' : window.location.hash)) return undefined;
    let cancelled = false;
    setHandoffBusy(true);
    setScreen('login');
    setError('');
    (async () => {
      try {
        const result = await consumeLandingHandoff(window, {
          landingUrl: import.meta.env.VITE_LANDING_URL,
          crmAuthApi,
          applyServerSession,
          acceptServerLogin,
          loadClinic: (clinicId) => base44.clinic.getById(clinicId),
          clinicAccessClosed,
          applyClinicSession,
          resolveClinicPlan,
        });
        if (cancelled || !result) return;
        if (!result.ok) {
          setError(result.error || t('remaining.signup.sessionHandoff'));
          setScreen('login');
          return;
        }
        if (setAuthData) setAuthData(result.user);
        navigate(result.path);
      } catch {
        if (!cancelled) {
          setError(t('remaining.signup.sessionHandoff'));
          setScreen('login');
        }
      } finally {
        if (!cancelled) setHandoffBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mock, navigate, setAuthData]);

  useEffect(() => {
    if (seconds <= 0) return undefined;
    const timer = setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  useEffect(() => {
    if (screen !== 'doctor') return undefined;
    const id = doctor.clinicId.trim();
    if (id.length < 2) {
      setLookup('');
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (mock) {
        if (!cancelled) {
          setLookup('found');
          setDoctor((prev) => ({ ...prev, clinicName: 'EvroDent Demo' }));
        }
        return;
      }
      const res = await crmAuthApi('clinic-lookup', { method: 'GET', query: { id } });
      if (cancelled) return;
      if (res.status === 200 && res.data?.name) {
        setLookup('found');
        setDoctor((prev) => ({ ...prev, clinicName: String(res.data.name) }));
      } else {
        setLookup('missing');
        setDoctor((prev) => ({ ...prev, clinicName: '' }));
      }
    }, 500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [doctor.clinicId, mock, screen]);

  const patch = (setter) => (partial) => setter((prev) => ({ ...prev, ...partial }));

  const finishLogin = async (payload, { remember = true } = {}) => {
    applyRememberPreference(localStorage, remember);
    const accepted = await withTimeout(acceptServerLogin(payload), LOGIN_TIMEOUT_MS, 'login_timeout');
    if (!accepted.success) {
      setError(t('remaining.signup.sessionRetry'));
      setScreen('login');
      return false;
    }
    if (setAuthData) setAuthData(accepted.user);
    navigate('/');
    return true;
  };

  const submitLogin = async (event) => {
    event.preventDefault();
    if (loginBusy) return;
    const problems = loginErrors(login);
    if (Object.keys(problems).length) {
      setError(loginFailMessage());
      return;
    }
    applyRememberPreference(localStorage, login.remember);
    if (login.remember) {
      localStorage.setItem(REMEMBER_KEY, JSON.stringify({ clinicId: login.clinicId.trim(), username: login.username.trim() }));
    } else {
      localStorage.removeItem(REMEMBER_KEY);
    }
    if (mock) {
      setError('');
      return;
    }
    setLoginBusy(true);
    setError('');
    try {
      const res = await withTimeout(crmAuthApi('login', {
        body: { clinic_id: login.clinicId.trim(), username: login.username.trim(), password: login.password },
      }), LOGIN_TIMEOUT_MS, 'login_timeout');
      if (res.status === 200 && res.data?.ok) {
        await finishLogin(res.data, { remember: login.remember });
        return;
      }
      if (res.status === 0) {
        setError(t('remaining.signup.serverDown'));
        return;
      }
      setError(res.status === 402 ? t('remaining.signup.subscriptionExpired') : loginFailMessage());
    } catch {
      setError(t('remaining.signup.serverDown'));
    } finally {
      setLoginBusy(false);
    }
  };

  const applyGoogle = async ({ credential, nonce: nonceValue, intent }) => {
    if (mock) return;
    setNotice('');
    setError('');
    setLoginBusy(true);
    try {
      const res = await withTimeout(crmAuthApi('google-auth', {
        body: { credential, nonce: nonceValue },
      }), LOGIN_TIMEOUT_MS, 'google_timeout');
      const linked = res.status === 200 && !!res.data?.linked;
      const outcome = googleOutcome({ intent, linked });
      if (outcome.action === 'login' && linked) {
        await finishLogin(res.data);
        return;
      }
      if (res.status === 200 && res.data?.proof && outcome.action === 'owner') {
        const profile = res.data.profile || {};
        setGoogleProof(res.data.proof);
        setRole('owner');
        setOwner((prev) => ({ ...prev, name: profile.name || prev.name }));
        setScreen('owner');
        return;
      }
      if (outcome.action === 'stay') {
        setNotice(STAFF_GOOGLE_NOTE);
        setScreen('role');
        return;
      }
      setError(GOOGLE_FAIL);
      setScreen(intent === 'login' ? 'login' : 'role');
    } catch {
      setError(GOOGLE_FAIL);
      setScreen(intent === 'login' ? 'login' : 'role');
    } finally {
      setLoginBusy(false);
    }
  };

  const applyGoogleRef = useRef(applyGoogle);
  applyGoogleRef.current = applyGoogle;

  useEffect(() => {
    if (parseLandingHandoff(window.location.hash)) return undefined;
    const parsed = parseGoogleReturn(window.location.hash);
    if (!parsed) return undefined;
    let nonceValue = '';
    let storedIntent = '';
    try {
      nonceValue = sessionStorage.getItem(GOOGLE_NONCE_KEY) || '';
      storedIntent = sessionStorage.getItem(GOOGLE_STATE_KEY) || '';
      sessionStorage.removeItem(GOOGLE_NONCE_KEY);
    } catch { /* ignore */ }
    const intent = parsed.state || storedIntent || 'login';
    if (intent === 'signup-owner') moveGoogleOwnerReturnToRegister(window, intent);
    else window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    if (parsed.error || !parsed.credential || !nonceValue) {
      setError(GOOGLE_FAIL);
      setScreen(intent === 'login' ? 'login' : 'role');
      return undefined;
    }
    applyGoogleRef.current({ credential: parsed.credential, nonce: nonceValue, intent });
    return undefined;
  }, []);

  const googlePhone = () => canonicalPhone(`+998${owner.phone.replace(/\D/g, '')}`);

  const openSession = async () => {
    if (mock) {
      const expiresAt = Date.now() + SIGNUP_TTL_MS;
      setToken('su_preview');
      setTokenExpires(expiresAt);
      return 'su_preview';
    }
    const res = googleProof
      ? await crmAuthApi('google-complete', {
        body: {
          proof: googleProof,
          name: owner.name.trim(),
          phone: googlePhone(),
          clinic: { name: owner.clinicName.trim(), plan: 'pro' },
          city: owner.city,
          consent: true,
          terms_version: CONSENT_VERSION,
        },
      })
      : await crmAuthApi('signup-session', {
        body: {
          role: 'owner',
          clinic_name: owner.clinicName.trim(),
          name: owner.name.trim(),
          username: owner.username.trim(),
          phone: `+998${owner.phone.replace(/\D/g, '')}`,
          city: owner.city,
          password: owner.password,
          plan: 'pro',
          terms_version: CONSENT_VERSION,
          consent: true,
        },
      });
    if (googleProof && res.status === 200 && res.data?.session) {
      setGoogleLogin(res.data);
      setClinicId(res.data.clinic?.id || res.data.clinic_id || '');
      setError('');
      return 'google-created';
    }
    const failure = signupSessionFailure(res);
    if (failure) {
      const shown = sessionErrorPresentation(failure);
      setError(shown.banner);
      setErrors(shown.errors);
      setToken('');
      setTokenExpires(0);
      setScreen(failure.screen);
      return '';
    }
    const expiresAt = Date.parse(res.data.expires_at) || (Date.now() + SIGNUP_TTL_MS);
    setToken(res.data.signup_token);
    setTokenExpires(expiresAt);
    setError('');
    return res.data.signup_token;
  };

  const ensureSession = async () => {
    if (sessionStillValid(token, tokenExpires)) return token;
    return openSession();
  };

  const submitCard = async (event) => {
    event?.preventDefault();
    const next = { card: cardNumberError(card.card), expiry: expiryError(card.expiry) };
    setErrors(next);
    if (next.card || next.expiry) return;
    setBusy(true);
    try {
      const sessionToken = await ensureSession();
      if (!sessionToken) return;
      if (mock) {
        setCardToken('MOCK-preview');
        setPhoneMask('+998 •• ••• •• 67');
        setSeconds(59);
        setScreen('sms');
        return;
      }
      const result = await requestCard('live', {
        cardNumber: card.card.replace(/\D/g, ''),
        expiry: card.expiry,
        token: sessionToken,
      });
      setCardToken(result.card_token);
      setPhoneMask(result.phone_mask || '+998 •• ••• •• 67');
      setSeconds(59);
      setScreen('sms');
    } catch {
      setScreen('cardError');
    } finally {
      setBusy(false);
    }
  };

  const submitSms = async () => {
    const code = digits.join('');
    if (smsError(code)) {
      setError(t('remaining.signup.badCode'));
      return;
    }
    setBusy(true);
    try {
      if (mock) {
        if (code !== '123456') {
          setScreen('cardError');
          return;
        }
        setProof('preview-proof');
        setMask('•••• 0000');
        setClinicId(slugifyClinicName(owner.clinicName));
        setScreen('trial');
        return;
      }
      const verified = await verifyCard('live', { cardToken, smsCode: code, expiry: card.expiry, token });
      setProof(verified.proof);
      setMask(verified.masked_pan || '•••• 0000');
      const created = googleProof
        ? await crmAuthApi('google-complete', {
          body: {
            proof: googleProof,
            signup_token: token,
            card_proof: verified.proof,
            name: owner.name.trim(),
            phone: googlePhone(),
            clinic: { name: owner.clinicName.trim(), plan },
            consent: true,
            terms_version: CONSENT_VERSION,
          },
        })
        : await crmAuthApi('register', { body: { signup_token: token, proof: verified.proof } });
      const id = created.data?.clinic_id || created.data?.clinic?.id;
      if (created.status !== 200 || !id) {
        setScreen('cardError');
        return;
      }
      reportV3Registration({ status: created.status, clinicId: id, role: 'owner', plan });
      await attachCard('live', { clinicId: id, proof: verified.proof, consentVersion: CONSENT_VERSION, token });
      setClinicId(id);
      if (created.data?.session) setGoogleLogin(created.data);
      setScreen('trial');
    } catch {
      setScreen('cardError');
    } finally {
      setBusy(false);
    }
  };

  const submitDoctor = async (event) => {
    event.preventDefault();
    const problems = doctorErrors(doctor);
    setErrors(problems);
    if (Object.keys(problems).length || lookup !== 'found') return;
    if (mock) {
      setScreen('pending');
      return;
    }
    const res = await crmAuthApi('doctor-register', {
      body: {
        clinic_id: doctor.clinicId.trim(),
        name: doctor.name.trim(),
        username: doctor.username.trim(),
        password: doctor.password,
        phone: `+998 ${doctor.phone}`,
        specialty: doctor.specialty === 'boshqa' ? doctor.specialtyOther : doctor.specialty,
      },
    });
    if (res.status === 200 && res.data?.ok) setScreen('pending');
    else setErrors({ username: res.data?.error === 'username_taken' ? t('staff.usernameTaken') : t('remaining.signup.requestFailed') });
  };

  const goDash = async () => {
    if (mock) {
      setScreen('created');
      return;
    }
    if (googleLogin?.session) {
      const ok = await finishLogin(googleLogin);
      if (!ok) navigate('/login');
      return;
    }
    const res = await crmAuthApi('login', {
      body: { clinic_id: clinicId, username: owner.username.trim(), password: owner.password },
    });
    if (res.status === 200 && res.data?.ok) await finishLogin(res.data);
    else navigate('/login');
  };

  let body = null;
  if (handoffBusy || screen === 'splash') body = <SplashScreen />;
  else if (screen === 'login') {
    body = (
      <LoginScreen
        form={login}
        set={patch(setLogin)}
        error={error}
        busy={loginBusy}
        onSubmit={submitLogin}
        onForgot={() => setScreen('reset')}
        onRegister={() => { setNotice(''); setScreen('role'); }}
        onHelp={() => setScreen('support')}
        onTip={() => setLogin((prev) => ({ ...prev, tip: !prev.tip }))}
        onBack={() => navigate('/landing')}
        google={(
          <GoogleContinue
            disabled={loginBusy}
            intent="login"
            onCredential={applyGoogle}
            onError={(text) => setError(text || GOOGLE_FAIL)}
          />
        )}
      />
    );
  } else if (screen === 'role') {
    const roleControls = signupRoleControls(role, loginBusy);
    body = (
      <RoleScreen
        role={role}
        onRole={(next) => { setNotice(''); setRoleNudge(false); setRole(next); }}
        onNext={() => { setError(''); setScreen(role === 'staff' ? 'doctor' : 'owner'); }}
        onLogin={() => setScreen('login')}
        onHelp={() => setScreen('support')}
        onBack={() => setScreen('login')}
        notice={notice}
        roleNudge={roleNudge}
        google={(
          <GoogleContinue
            disabled={roleControls.googleDisabled}
            needsRole={roleControls.googleNeedsRole}
            intent={googleIntent({ screen: 'role', role })}
            onCredential={applyGoogle}
            onError={(text) => setNotice(text || GOOGLE_FAIL)}
            onNeedRole={() => {
              setNotice(GOOGLE_ROLE_FIRST);
              setRoleNudge(true);
            }}
          />
        )}
      />
    );
  } else if (screen === 'owner') {
    body = (
      <OwnerScreen
        form={owner}
        errors={errors}
        set={patch(setOwner)}
        googleMode={!!googleProof}
        banner={error}
        busy={busy}
        onSubmit={async (event) => {
          event.preventDefault();
          const problems = ownerErrors(owner, { google: !!googleProof });
          setErrors(problems);
          if (Object.keys(problems).length) {
            setError('');
            return;
          }
          setBusy(true);
          try {
            if (mock) {
              setClinicId(slugifyClinicName(owner.clinicName));
              setScreen('created');
              return;
            }
            if (googleProof) {
              const created = await crmAuthApi('google-complete', {
                body: {
                  proof: googleProof,
                  name: owner.name.trim(),
                  phone: googlePhone(),
                  clinic: { name: owner.clinicName.trim(), plan: 'pro' },
                  city: owner.city,
                  consent: true,
                  terms_version: CONSENT_VERSION,
                },
              });
              if (created.status === 200 && created.data?.session) {
                const googleClinicId = created.data.clinic?.id || created.data.clinic_id || '';
                reportV3Registration({ status: created.status, clinicId: googleClinicId, role: 'owner', plan: 'pro' });
                setGoogleLogin(created.data);
                setClinicId(googleClinicId);
                const ok = await finishLogin(created.data);
                if (!ok) setError(t('remaining.signup.sessionRetry'));
                return;
              }
              const failure = signupSessionFailure(created);
              const shown = sessionErrorPresentation(failure || { message: t('remaining.signup.clinicCreateFailed'), field: '' });
              setError(shown.banner || shown.errors[Object.keys(shown.errors)[0]] || t('remaining.signup.clinicCreateFailed'));
              setErrors(shown.errors);
              return;
            }
            const sessionToken = await openSession();
            if (!sessionToken) return;
            const created = await crmAuthApi('register', { body: { signup_token: sessionToken } });
            const id = created.data?.clinic_id;
            if (created.status !== 200 || !id) {
              setError(t('remaining.signup.clinicCreateFailed'));
              return;
            }
            reportV3Registration({ status: created.status, clinicId: id, role: 'owner', plan });
            setClinicId(id);
            const loginRes = await crmAuthApi('login', {
              body: { clinic_id: id, username: owner.username.trim(), password: owner.password },
            });
            if (loginRes.status === 200 && loginRes.data?.ok) {
              const ok = await finishLogin(loginRes.data);
              if (!ok) setError(t('remaining.signup.sessionRetry'));
              return;
            }
            setError(t('remaining.signup.clinicOpenedLogin'));
            setScreen('created');
          } finally {
            setBusy(false);
          }
        }}
        onRole={() => setScreen('role')}
        onLogin={() => setScreen('login')}
        onHelp={() => setScreen('support')}
        onBack={() => setScreen('role')}
        google={(
          <GoogleContinue
            intent="signup-owner"
            onCredential={applyGoogle}
            onError={(text) => setError(text || GOOGLE_FAIL)}
          />
        )}
      />
    );
  } else if (screen === 'doctor') {
    body = (
      <DoctorScreen
        form={doctor}
        errors={errors}
        lookup={lookup}
        set={(partial) => {
          setDoctor((prev) => ({ ...prev, ...partial }));
          if ('clinicId' in partial) setLookup('');
        }}
        onSubmit={submitDoctor}
        onRole={() => setScreen('role')}
        onLogin={() => setScreen('login')}
        onHelp={() => setScreen('support')}
        onMissing={() => setDoctor((prev) => ({ ...prev, sheet: !prev.sheet }))}
        onBack={() => setScreen('role')}
      />
    );
  } else if (screen === 'tariff') {
    body = (
      <TariffScreen
        plan={plan}
        onPlan={setPlan}
        onNext={() => setScreen('order')}
        onLater={() => { setPlan('pro'); setScreen('order'); }}
        onBack={() => setScreen('owner')}
      />
    );
  } else if (screen === 'order') {
    body = (
      <OrderScreen
        plan={plan}
        until={until}
        consent={orderConsent}
        onConsent={setOrderConsent}
        onEdit={() => setScreen('tariff')}
        onNext={() => setScreen('card')}
        onBack={() => setScreen('tariff')}
        onHelp={() => setScreen('support')}
      />
    );
  } else if (screen === 'card') {
    body = (
      <CardScreen
        form={card}
        errors={errors}
        set={(partial) => setCard((prev) => ({
          ...prev,
          ...partial,
          card: 'card' in partial ? formatCard(partial.card) : prev.card,
          expiry: 'expiry' in partial ? formatExpiry(partial.expiry) : prev.expiry,
        }))}
        onSubmit={submitCard}
        onBack={() => setScreen('order')}
        onHelp={() => setScreen('support')}
        busy={busy}
        plan={plan}
        until={until}
      />
    );
  } else if (screen === 'sms') {
    body = (
      <SmsScreen
        digits={digits}
        phoneMask={phoneMask}
        seconds={seconds}
        error={error}
        onDigit={(index, value) => {
          const next = [...digits];
          next[index] = value.replace(/\D/g, '').slice(-1);
          setDigits(next);
        }}
        onResend={() => { if (seconds === 0) { setSeconds(59); submitCard(); } }}
        onSubmit={submitSms}
        onBack={() => setScreen('card')}
        onHelp={() => setScreen('support')}
      />
    );
  } else if (screen === 'trial') {
    body = <TrialScreen plan={plan} until={until} amount={planById(plan).price} mask={mask} onNext={() => setScreen('created')} />;
  } else if (screen === 'cardError') {
    body = (
      <CardErrorScreen
        plan={plan}
        onRetry={() => setScreen('card')}
        onHelp={() => setScreen('support')}
        onLater={() => setScreen('order')}
      />
    );
  } else if (screen === 'created') {
    body = (
      <CreatedScreen
        clinicId={clinicId || slugifyClinicName(owner.clinicName)}
        onCopy={() => navigator.clipboard?.writeText(clinicId)}
        onShare={() => navigator.share?.({ text: t('remaining.signup.shareInvite', { id: clinicId }) }).catch(() => {})}
        onInvite={() => navigator.share?.({ text: t('remaining.signup.shareInvite', { id: clinicId }) }).catch(() => {})}
        onDash={goDash}
      />
    );
  } else if (screen === 'pending') {
    body = (
      <PendingScreen
        clinicId={doctor.clinicId}
        clinicName={doctor.clinicName}
        onCheck={() => setError(t('remaining.signup.notConfirmed'))}
        onChange={() => setScreen('doctor')}
        onLogin={() => setScreen('login')}
      />
    );
  } else if (screen === 'reset') {
    body = (
      <ResetIdentityScreen
        who={reset.who}
        setWho={(who) => setReset((prev) => ({ ...prev, who }))}
        clinicId={reset.clinicId}
        username={reset.username}
        onClinic={(value) => setReset((prev) => ({ ...prev, clinicId: value }))}
        onUser={(value) => setReset((prev) => ({ ...prev, username: value }))}
        error={error}
        onNext={() => {
          if (!reset.clinicId.trim() || !reset.username.trim()) {
            setError(resetFailMessage());
            return;
          }
          setError('');
          setScreen(reset.who === 'staff' ? 'resetStaff' : 'resetOwner');
        }}
        onLogin={() => setScreen('login')}
        onHelp={() => setScreen('support')}
        onBack={() => setScreen('login')}
      />
    );
  } else if (screen === 'resetStaff') {
    body = (
      <ResetStaffScreen
        onLogin={() => setScreen('login')}
        onHelp={() => setScreen('support')}
        onBack={() => setScreen('reset')}
        who={reset.who}
        onWho={(who) => { setReset((prev) => ({ ...prev, who })); setScreen(who === 'owner' ? 'reset' : 'resetStaff'); }}
        clinicId={reset.clinicId}
        username={reset.username}
      />
    );
  } else if (screen === 'resetOwner') {
    body = (
      <ResetOwnerScreen
        clinicId={reset.clinicId}
        username={reset.username}
        password={reset.password}
        onPassword={(value) => setReset((prev) => ({ ...prev, password: value }))}
        onSave={() => setScreen('login')}
        onLogin={() => setScreen('login')}
        onHelp={() => setScreen('support')}
        onBack={() => setScreen('reset')}
      />
    );
  } else if (screen === 'support') {
    body = (
      <SupportScreen
        topic={support.topic}
        message={support.message}
        onTopic={(topic) => setSupport((prev) => ({ ...prev, topic }))}
        onMessage={(message) => setSupport((prev) => ({ ...prev, message }))}
        onSend={() => setSupport((prev) => ({ ...prev, sent: true, message: '' }))}
        onBack={() => setScreen('login')}
      />
    );
  }

  return (
    <>
      {isV3SignupScreen(screen) ? <SignupMetaPixel v3 /> : null}
      <Stage>{body}</Stage>
    </>
  );
}
