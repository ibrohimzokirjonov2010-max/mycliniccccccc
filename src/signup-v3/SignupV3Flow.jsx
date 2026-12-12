import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { crmAuthApi } from '@/api/supabaseClient';
import { attachCard, requestCard, verifyCard } from '@/api/cardBindingClient';
import { acceptServerLogin } from '@/lib/acceptServerLogin';
import { CONSENT_VERSION } from '@/config/cardBinding';
import { useAuth } from '@/lib/AuthContext';
import SignupMetaPixel from '@/components/register/SignupMetaPixel';
import { isV3SignupScreen, reportV3Registration } from '@/lib/metaPixel';
import { slugifyClinicName } from '@/lib/clinicSlug';
import { Stage } from './ui';
import {
  CardErrorScreen, CardScreen, CreatedScreen, DoctorScreen, LoginScreen, OrderScreen, OwnerScreen,
  PendingScreen, ResetIdentityScreen, ResetOwnerScreen, ResetStaffScreen, RoleScreen, SmsScreen,
  SplashScreen, SupportScreen, TariffScreen, TrialScreen,
} from './screens';
import {
  LOGIN_FAIL, RESET_FAIL, cardNumberError, doctorErrors, expiryError, formatPhone, loginErrors,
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
  const { setAuthData } = useAuth();
  const remembered = useMemo(readRemember, []);
  const [screen, setScreen] = useState(initial);
  const [role, setRole] = useState('');
  const [plan, setPlan] = useState('pro');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [lookup, setLookup] = useState('');
  const [token, setToken] = useState('');
  const [cardToken, setCardToken] = useState('');
  const [proof, setProof] = useState('');
  const [mask, setMask] = useState('');
  const [phoneMask, setPhoneMask] = useState('');
  const [clinicId, setClinicId] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState({
    clinicId: remembered.clinicId || '',
    username: remembered.username || '',
    password: '',
    remember: !!remembered.clinicId,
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

  useEffect(() => {
    if (initial !== 'splash') return undefined;
    const timer = setTimeout(() => setScreen('login'), 700);
    return () => clearTimeout(timer);
  }, [initial]);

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

  const finishLogin = async (payload) => {
    const accepted = await acceptServerLogin(payload);
    if (!accepted.success) {
      setError('Sessiya ochilmadi');
      return;
    }
    if (setAuthData) setAuthData(accepted.user);
    navigate('/');
  };

  const submitLogin = async (event) => {
    event.preventDefault();
    const problems = loginErrors(login);
    if (Object.keys(problems).length) {
      setError(LOGIN_FAIL);
      return;
    }
    if (login.remember) {
      localStorage.setItem(REMEMBER_KEY, JSON.stringify({ clinicId: login.clinicId.trim(), username: login.username.trim() }));
    } else {
      localStorage.removeItem(REMEMBER_KEY);
    }
    if (mock) {
      setError('');
      return;
    }
    const res = await crmAuthApi('login', {
      body: { clinic_id: login.clinicId.trim(), username: login.username.trim(), password: login.password },
    });
    if (res.status === 200 && res.data?.ok) {
      await finishLogin(res.data);
      return;
    }
    setError(res.status === 402 ? 'Obuna muddati tugagan' : LOGIN_FAIL);
  };

  const openSession = async () => {
    if (mock) {
      setToken('su_preview');
      return true;
    }
    const res = await crmAuthApi('signup-session', {
      body: {
        role: 'owner',
        clinic_name: owner.clinicName.trim(),
        name: owner.name.trim(),
        username: owner.username.trim(),
        phone: `+998${owner.phone.replace(/\D/g, '')}`,
        city: owner.city,
        password: owner.password,
        plan,
        terms_version: CONSENT_VERSION,
        consent: true,
        auto_charge_consent: true,
      },
    });
    if (res.status !== 200 || !res.data?.signup_token) {
      setError('Ro‘yxatdan o‘tishni boshlab bo‘lmadi');
      setScreen('owner');
      return '';
    }
    setToken(res.data.signup_token);
    return res.data.signup_token;
  };

  const submitCard = async (event) => {
    event?.preventDefault();
    const next = { card: cardNumberError(card.card), expiry: expiryError(card.expiry) };
    setErrors(next);
    if (next.card || next.expiry) return;
    setBusy(true);
    try {
      const sessionToken = token || await openSession();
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
      setError('Kod noto‘g‘ri');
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
      const created = await crmAuthApi('register', { body: { signup_token: token, proof: verified.proof } });
      const id = created.data?.clinic_id;
      if (created.status !== 200 || !id) {
        setScreen('cardError');
        return;
      }
      reportV3Registration({ status: created.status, clinicId: id, role: 'owner', plan });
      await attachCard('mock', { clinicId: id, proof: verified.proof, consentVersion: CONSENT_VERSION, token });
      setClinicId(id);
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
    else setErrors({ username: res.data?.error === 'username_taken' ? 'Bu login band' : 'So‘rov yuborilmadi' });
  };

  const goDash = async () => {
    if (mock) {
      setScreen('created');
      return;
    }
    const res = await crmAuthApi('login', {
      body: { clinic_id: clinicId, username: owner.username.trim(), password: owner.password },
    });
    if (res.status === 200 && res.data?.ok) await finishLogin(res.data);
    else navigate('/login');
  };

  let body = null;
  if (screen === 'splash') body = <SplashScreen />;
  else if (screen === 'login') {
    body = (
      <LoginScreen
        form={login}
        set={patch(setLogin)}
        error={error}
        onSubmit={submitLogin}
        onForgot={() => setScreen('reset')}
        onRegister={() => setScreen('role')}
        onHelp={() => setScreen('support')}
        onTip={() => setLogin((prev) => ({ ...prev, tip: !prev.tip }))}
        onBack={() => navigate('/landing')}
      />
    );
  } else if (screen === 'role') {
    body = (
      <RoleScreen
        role={role}
        onRole={setRole}
        onNext={() => setScreen(role === 'staff' ? 'doctor' : 'owner')}
        onLogin={() => setScreen('login')}
        onHelp={() => setScreen('support')}
        onBack={() => setScreen('login')}
      />
    );
  } else if (screen === 'owner') {
    body = (
      <OwnerScreen
        form={owner}
        errors={errors}
        set={patch(setOwner)}
        onSubmit={(event) => {
          event.preventDefault();
          const problems = ownerErrors(owner);
          setErrors(problems);
          if (!Object.keys(problems).length) setScreen('tariff');
        }}
        onRole={() => setScreen('role')}
        onLogin={() => setScreen('login')}
        onHelp={() => setScreen('support')}
        onBack={() => setScreen('role')}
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
        onShare={() => navigator.share?.({ text: `EvroDent CRM'da klinikamizga qo'shiling. Klinika ID: ${clinicId}` }).catch(() => {})}
        onInvite={() => navigator.share?.({ text: `EvroDent CRM'da klinikamizga qo'shiling. Klinika ID: ${clinicId}` }).catch(() => {})}
        onDash={goDash}
      />
    );
  } else if (screen === 'pending') {
    body = (
      <PendingScreen
        clinicId={doctor.clinicId}
        clinicName={doctor.clinicName}
        onCheck={() => setError('Hali tasdiqlanmagan')}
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
            setError(RESET_FAIL);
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
