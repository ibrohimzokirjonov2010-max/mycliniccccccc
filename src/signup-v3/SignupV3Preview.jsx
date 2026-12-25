import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { GoogleMark, Stage } from './ui';
import { sessionErrorPresentation, signupSessionFailure } from './sessionErrors';
import { useTranslation } from '@/i18n/LanguageContext';
import {
  CardErrorScreen, CardScreen, CreatedScreen, DoctorScreen, LoginScreen, OrderScreen, OwnerScreen,
  PendingScreen, ResetIdentityScreen, ResetOwnerScreen, ResetStaffScreen, RoleScreen, SmsScreen,
  SplashScreen, SupportScreen, TariffScreen, TrialScreen,
} from './screens';

const SCREEN_IDS = [
  'splash', 'login', 'role', 'owner', 'doctor', 'tariff', 'order', 'card',
  'sms', 'trial', 'cardError', 'created', 'pending', 'reset', 'resetStaff',
  'resetOwner', 'support',
];

const SCREEN_LABEL_KEYS = {
  splash: 'remaining.signup.previewSplash',
  login: 'remaining.signup.previewLogin',
  role: 'remaining.signup.previewRole',
  owner: 'remaining.signup.previewOwner',
  doctor: 'remaining.signup.previewDoctor',
  tariff: 'remaining.signup.previewPlan',
  order: 'remaining.signup.previewOrder',
  card: 'remaining.signup.previewCard',
  sms: 'remaining.signup.previewSms',
  trial: 'remaining.signup.previewTrial',
  cardError: 'remaining.signup.previewError',
  created: 'remaining.signup.previewCreated',
  pending: 'remaining.signup.previewPending',
  reset: 'remaining.signup.previewReset',
  resetStaff: 'remaining.signup.previewStaff',
  resetOwner: 'remaining.signup.previewNewPassword',
  support: 'remaining.signup.previewHelp',
};

const noop = () => {};

export default function SignupV3Preview() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const initial = params.get('screen') || 'login';
  const [screen, setScreen] = useState(SCREEN_IDS.includes(initial) ? initial : 'login');
  const [role, setRole] = useState('');
  const choose = (id) => {
    setScreen(id);
    setParams({ screen: id }, { replace: true });
  };
  const demo = params.get('demo') || '';
  const failure = demo ? signupSessionFailure({ status: demo === 'too_many_requests' ? 429 : 400, data: { error: demo } }) : null;
  const shown = sessionErrorPresentation(failure);
  const owner = {
    clinicName: demo ? 'Smile Dent' : '',
    name: demo ? 'Dilshod Karimov' : '',
    phone: demo ? '90 123 45 67' : '',
    city: '',
    username: demo === 'bad_username' ? 'admin' : '',
    password: demo ? 'secret12' : '',
    consent: !!demo,
  };
  const ownerErrors = shown.errors;
  const doctor = { clinicId: 'smile-dent', clinicName: 'Smile Dent', name: '', phone: '', specialty: '', username: '', password: '' };

  let body = null;
  if (screen === 'splash') body = <SplashScreen />;
  else if (screen === 'login') body = <LoginScreen form={{ clinicId: '', username: '', password: '', remember: true, tip: false }} set={noop} error="" onSubmit={(e) => e.preventDefault()} onForgot={() => choose('reset')} onRegister={() => choose('role')} onHelp={() => choose('support')} onTip={noop} onGoogle={noop} onBack={() => choose('splash')} />;
  else if (screen === 'role') body = (
    <RoleScreen
      role={role}
      onRole={setRole}
      onNext={noop}
      onLogin={() => choose('login')}
      onHelp={() => choose('support')}
      onBack={() => choose('login')}
      google={(
        <div className={`ev3-google${!role ? ' dis need-role' : ''}`}>
          <button type="button" className="ev3-google-face" onClick={(event) => event.preventDefault()}>
            <GoogleMark /> {t('signup.google')}
          </button>
        </div>
      )}
    />
  );
  else if (screen === 'owner') body = <OwnerScreen form={owner} errors={ownerErrors} banner={shown.banner} googleMode={params.get('google') === '1'} set={noop} onSubmit={(e) => e.preventDefault()} onRole={() => choose('role')} onLogin={() => choose('login')} onHelp={() => choose('support')} onGoogle={noop} onBack={() => choose('role')} />;
  else if (screen === 'doctor') body = <DoctorScreen form={doctor} errors={{}} lookup="found" set={noop} onSubmit={(e) => e.preventDefault()} onRole={() => choose('role')} onLogin={() => choose('login')} onHelp={() => choose('support')} onMissing={noop} onBack={() => choose('role')} />;
  else if (screen === 'tariff') body = <TariffScreen plan="pro" onPlan={noop} onNext={() => choose('order')} onLater={noop} onBack={() => choose('owner')} />;
  else if (screen === 'order') body = <OrderScreen plan="pro" until="22.12.2026" consent={false} onConsent={noop} onEdit={() => choose('tariff')} onNext={() => choose('card')} onBack={() => choose('tariff')} onHelp={() => choose('support')} />;
  else if (screen === 'card') body = <CardScreen form={{ card: '', expiry: '' }} errors={{}} set={noop} onSubmit={(e) => e.preventDefault()} onBack={() => choose('order')} onHelp={() => choose('support')} plan="pro" until="22.12.2026" />;
  else if (screen === 'sms') body = <SmsScreen digits={['', '', '', '', '', '']} phoneMask="+998 •• ••• •• 67" seconds={59} error="" onDigit={noop} onResend={noop} onSubmit={noop} onBack={() => choose('card')} onHelp={() => choose('support')} />;
  else if (screen === 'trial') body = <TrialScreen plan="pro" until="22.12.2026" amount={189000} mask="•••• 0000" onNext={() => choose('created')} />;
  else if (screen === 'cardError') body = <CardErrorScreen plan="pro" onRetry={() => choose('card')} onHelp={() => choose('support')} onLater={() => choose('order')} />;
  else if (screen === 'created') body = <CreatedScreen clinicId="smile-dent" onCopy={noop} onShare={noop} onDash={noop} onInvite={noop} />;
  else if (screen === 'pending') body = <PendingScreen clinicId="smile-dent" clinicName="Smile Dent" onCheck={noop} onChange={() => choose('doctor')} onLogin={() => choose('login')} />;
  else if (screen === 'reset') body = <ResetIdentityScreen who="owner" setWho={noop} clinicId="" username="" onClinic={noop} onUser={noop} onNext={noop} onLogin={() => choose('login')} onHelp={() => choose('support')} onBack={() => choose('login')} />;
  else if (screen === 'resetStaff') body = <ResetStaffScreen onLogin={() => choose('login')} onHelp={() => choose('support')} onBack={() => choose('reset')} who="staff" onWho={() => choose('reset')} clinicId="smile-dent" username="aziza.r" />;
  else if (screen === 'resetOwner') body = <ResetOwnerScreen clinicId="smile-dent" username="dilshod.k" password="dilshodk" onPassword={noop} onSave={noop} onLogin={() => choose('login')} onHelp={() => choose('support')} onBack={() => choose('reset')} />;
  else body = <SupportScreen topic="" message="" onTopic={noop} onMessage={noop} onSend={noop} onBack={() => choose('login')} />;

  return (
    <div className="ev3-gallery">
      <nav className="ev3-gallery-nav" aria-label={t('remaining.signup.previewScreens')}>
        {SCREEN_IDS.map((id) => (
          <button key={id} type="button" onClick={() => choose(id)} style={{ height: 32, flex: 'none', whiteSpace: 'nowrap', borderRadius: 999, border: screen === id ? '0' : '1px solid #e3e8ef', background: screen === id ? '#0e7a8b' : '#fff', color: screen === id ? '#fff' : '#0c1222', fontWeight: 700, padding: '0 12px', cursor: 'pointer' }}>
            {t(SCREEN_LABEL_KEYS[id])}
          </button>
        ))}
      </nav>
      <Stage>{body}</Stage>
    </div>
  );
}
