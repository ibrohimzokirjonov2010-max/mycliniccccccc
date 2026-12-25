import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Building2, UserPlus, Loader2, 
  AlertCircle, ChevronLeft,
  Stethoscope, Settings as SettingsIcon
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { crmAuthApi } from '@/api/supabaseClient';
import { loginPlaceholder, registerFieldErrors } from '@/lib/registerStep';
import { acceptServerLogin } from '@/lib/acceptServerLogin';
import GoogleAuthButton, { readGooglePending, clearGooglePending } from '@/components/auth/GoogleAuthButton';
import GoogleSignupFinish from '@/components/auth/GoogleSignupFinish';
import { useAuth } from '@/lib/AuthContext';
import { useTranslation } from '@/i18n/LanguageContext';
import SignupMetaPixel, { reportSignupComplete } from '@/components/register/SignupMetaPixel';
import { MyClinicLogoImage } from '@/components/ui/ShifoCrmLogo';
import { normalizeClinicBilling } from '@/utils/superAdminBilling';
import { LANDING_PLANS, TRIAL_DAYS } from '@/config/landingPricing';
import { CARD_BINDING_REQUIRED, CONSENT_VERSION } from '@/config/cardBinding';
import { SIGNUP_V3, UZ_CITIES } from '@/config/signupV3';
import { attachCard, getBindingStatus, precheckCard } from '@/api/cardBindingClient';
import CardBindingStep from '@/components/register/CardBindingStep';
import { applyPhoneMask, readPhoneMaskChange } from '@/lib/utils';

const CYR = { а:'a',б:'b',в:'v',г:'g',ғ:'g',д:'d',е:'e',ё:'yo',ж:'j',з:'z',и:'i',й:'y',к:'k',қ:'q',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ў:'o',ф:'f',х:'x',ҳ:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sh',ъ:'',ы:'i',ь:'',э:'e',ю:'yu',я:'ya' };
// Klinika nomidan havola (slug): lotin, kichik harf, defis.
export const slugifyClinic = (name = '') => String(name)
  .toLowerCase()
  .split('').map((ch) => (CYR[ch] !== undefined ? CYR[ch] : ch)).join('')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[ʻʼ'`‘’]/g, '')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 40);
const cleanSlugInput = (v = '') => String(v).toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-{2,}/g, '-');
const formatUzPhone = (raw = '') => applyPhoneMask(raw);

export default function Register() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { setAuthData } = useAuth();
  const [searchParams] = useSearchParams();
  const fromLanding = searchParams.get('from') === 'landing';
  // Landing'dan tanlangan tarif (basic | pro | premium). Bo'lmasa — mavjud standart: basic.
  const planParam = String(searchParams.get('plan') || '').toLowerCase();
  const selectedPlan = LANDING_PLANS.find((p) => p.id === 'pro') || LANDING_PLANS.find((p) => p.id === planParam) || LANDING_PLANS[0];
  // The public trial is Pro. Send that tier only, never a clinic id or name.
  const explicitPlan = selectedPlan.id === 'pro' ? 'pro' : '';
  const [role, setRole] = useState(fromLanding ? 'admin' : null); // 'admin' or 'doctor'
  const [googlePending, setGooglePending] = useState(() => readGooglePending());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  // Karta biriktirish qadami (VITE_CARD_BINDING_REQUIRED yoki ?card_demo=1). Default: o'chiq.
  const cardDemo = searchParams.get('card_demo') === '1';
  const bindingWanted = CARD_BINDING_REQUIRED || cardDemo;
  const [step, setStep] = useState('form'); // 'form' | 'card'
  const [bindMode, setBindMode] = useState('live'); // live | mock | local-mock
  const [cardError, setCardError] = useState('');
  const createdClinicRef = useRef(null); // klinika yaratilgan bo'lsa (attach xatosida qayta yaratmaslik uchun)
  const [signupToken, setSignupToken] = useState('');
  const [signupSource, setSignupSource] = useState('register');
  const [googleDraft, setGoogleDraft] = useState(null);
  const [createdClinicId, setCreatedClinicId] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [city, setCity] = useState('');
  const [termsOk, setTermsOk] = useState(false);
  const [clinicLookup, setClinicLookup] = useState({ state: '', name: '' });
  
  // Registration Forms
  const [adminForm, setAdminForm] = useState({
    clinicName: '',
    clinicId: '',
    phone: '+998',
    username: '',
    password: ''
  });
  const [slugEdited, setSlugEdited] = useState(false);

  const [doctorForm, setDoctorForm] = useState({
    clinicId: '',
    fullName: '',
    specialty: 'Stomatolog', // i18n-allow: stored specialty value
    phone: '',
    username: '',
    password: '',
    commission: 30
  });

  const buildClinicPayload = (clinicId, provider) => normalizeClinicBilling({
    id: clinicId,
    name: adminForm.clinicName,
    // clinics.password ustuni NOT NULL (super-admin formasi bilan bir xil)
    password: adminForm.password,
    plan: selectedPlan.id,
    subscription_status: 'trialing',
    signup_source: fromLanding ? 'landing' : 'manual',
    phone: formatUzPhone(adminForm.phone),
    ...(provider ? { payment_provider: provider } : {}),
  });

  // Klinika yaratilgach: auto-login va CRM (karta bilan ham, kartasiz ham bir xil).
  const finishRegistration = async (clinicId) => {
    reportSignupComplete({ plan: explicitPlan });
    try {
      const loginResult = await base44.auth.login(clinicId, adminForm.username, adminForm.password);
      if (loginResult?.success && loginResult.user) {
        toast.success(t('remaining.register.clinicOpenedTrial', { days: TRIAL_DAYS }));
        if (setAuthData) setAuthData(loginResult.user);
        setTimeout(() => navigate('/admin/dashboard'), 100);
        return;
      }
    } catch (loginErr) {
      console.warn('Auto-login after register failed:', loginErr);
    }
    toast.success(t('remaining.register.clinicOpenedLogin'));
    navigate('/login');
  };

  useEffect(() => {
    if (!SIGNUP_V3 || role !== 'doctor') return undefined;
    const id = String(doctorForm.clinicId || '').trim();
    if (id.length < 2) {
      setClinicLookup({ state: '', name: '' });
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const res = await crmAuthApi('clinic-lookup', { method: 'GET', query: { id } });
      if (cancelled) return;
      if (res.status === 200 && res.data?.name) setClinicLookup({ state: 'found', name: String(res.data.name) });
      else setClinicLookup({ state: 'missing', name: '' });
    }, 500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [doctorForm.clinicId, role]);

  const handleSignupV3 = async () => {
    const fields = registerFieldErrors(adminForm, { requireDigit: true });
    if (ownerName.trim().length < 2) fields.ownerName = t('remaining.register.enterFullName');
    if (!termsOk) fields.terms = t('remaining.register.consentNeeded');
    if (Object.keys(fields).length) {
      setFieldErrors(fields);
      return;
    }
    setFieldErrors({});
    setLoading(true);
    try {
      const opened = await crmAuthApi('signup-session', {
        method: 'POST',
        body: {
          role: 'owner',
          clinic_name: adminForm.clinicName.trim(),
          name: ownerName.trim(),
          username: adminForm.username.trim().toLowerCase(),
          phone: formatUzPhone(adminForm.phone),
          city,
          password: adminForm.password,
          plan: 'pro',
          terms_version: CONSENT_VERSION,
          consent: true,
        },
      });
      if (opened.status !== 200 || !opened.data?.signup_token) {
        const known = {
          weak_password: t('remaining.register.weakPassword'),
          bad_username: t('remaining.register.badUsername'),
          consent_required: t('remaining.register.consentNeeded'),
          phone_format: t('remaining.register.phoneFormat'),
          too_many_requests: t('remaining.register.tooManySoon'),
        };
        setError(known[opened.data?.error] || t('remaining.register.signupStartFailed'));
        return;
      }
      const created = await crmAuthApi('register', {
        method: 'POST',
        body: { signup_token: opened.data.signup_token },
      });
      const clinicId = String(created.data?.clinic_id || '');
      if (created.status !== 200 || !clinicId) {
        setError(t('remaining.register.clinicCreateRetry'));
        return;
      }
      await finishRegistration(clinicId);
    } catch (err) {
      setError(err.message || t('remaining.register.genericError'));
    } finally {
      setLoading(false);
    }
  };

  const handleAdminRegister = async (e) => {
    e.preventDefault();
    setError('');
    if (SIGNUP_V3) {
      await handleSignupV3();
      return;
    }
    if (!adminForm.clinicId || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(adminForm.clinicId)) {
      const auto = slugifyClinic(adminForm.clinicName) || ('clinic-' + Math.random().toString(36).slice(2, 7));
      adminForm.clinicId = auto;
    }
    
    const fields = registerFieldErrors(adminForm);
    if (Object.keys(fields).length) {
      setFieldErrors(fields);
      return;
    }
    setFieldErrors({});
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(adminForm.clinicId)) {
      setError(t('remaining.register.slugFormat'));
      return;
    }

    setLoading(true);
    try {
      const clinicId = adminForm.clinicId.toLowerCase();
      const taken = await crmAuthApi('login-available', {
        method: 'GET',
        query: { username: String(adminForm.username || '').trim().toLowerCase() },
      });
      if (taken.status === 429) {
        setError(t('remaining.register.tooManySoon'));
        return;
      }
      if (taken.status !== 200) {
        setError(t('remaining.register.loginCheckFailed'));
        return;
      }
      if (taken.data?.available === false) {
        setFieldErrors({ username: t('staff.usernameTaken') });
        return;
      }

      if (bindingWanted) {
        // 1-qadam tugadi -> karta qadami. Avval Click holatini aniqlaymiz.
        const status = await getBindingStatus();
        if (status.mode === 'unavailable') {
          setError(t('remaining.register.cardServiceDown'));
          return;
        }
        // ?card_demo=1 (flag o'chiq) faqat TEST REJIMda ko'rsatiladi: Click haqiqiy ulangan bo'lsa — eski oqim.
        const demoOnly = cardDemo && !CARD_BINDING_REQUIRED;
        if (!(demoOnly && status.mode === 'live')) {
          const avail = await crmAuthApi('clinic-available', { method: 'GET', query: { id: clinicId } });
          const existing = avail.status === 200 ? [] : await base44.clinic.getAll();
          if ((avail.status === 200 && avail.data?.available === false) || existing.find((c) => String(c.id).toLowerCase() === clinicId)) {
            setError(t('remaining.register.clinicIdTaken'));
            return;
          }
          setBindMode(status.mode);
          setCardError('');
          setStep('card');
          return;
        }
      }

      // 14 kunlik sinov: super-admin "Sinov (14 kun)" bilan bir xil mantiq
      // (subscription_status=trialing, trial_ends_at va expires_at = bugun + 14 kun). DB sxemasi o'zgarmaydi.
      await base44.clinic.createClinic(
        buildClinicPayload(clinicId),
        { name: 'Admin', username: adminForm.username, password: adminForm.password }
      );
      await finishRegistration(clinicId);
    } catch (err) {
      setError(err.message || t('remaining.register.genericError'));
    } finally {
      setLoading(false);
    }
  };

  // Karta tasdiqlangan + rozilik berilgan: klinika yaratiladi, token serverda saqlanadi, CRM'ga kiramiz.
  const handleCardComplete = async ({ proof, consentVersion }) => {
    setCardError('');
    setLoading(true);
    if (SIGNUP_V3) {
      try {
        const created = signupSource === 'google'
          ? await crmAuthApi('google-complete', {
            method: 'POST',
            body: {
              proof: googlePending?.proof,
              signup_token: signupToken,
              card_proof: proof,
              name: googleDraft?.name,
              phone: googleDraft?.phone,
              clinic: { name: googleDraft?.clinicName, plan: selectedPlan.id },
              consent: true,
              auto_charge_consent: true,
              terms_version: CONSENT_VERSION,
            },
          })
          : await crmAuthApi('register', {
            method: 'POST',
            body: { signup_token: signupToken, proof },
          });
        const clinicId = String(created.data?.clinic_id || created.data?.clinic?.id || '');
        if (created.status !== 200 || !created.data?.ok || !clinicId) {
          const known = {
            card_required: t('remaining.register.cardNotVerified'),
            signup_expired: t('remaining.register.sessionExpiredRestart'),
            clinic_taken: t('remaining.register.clinicNameTaken'),
          };
          setCardError(known[created.data?.error] || t('remaining.register.clinicNotCreated'));
          return;
        }
        await attachCard(bindMode, { clinicId, proof, consentVersion, token: signupToken });
        if (signupSource === 'google' && created.data.user) {
          const accepted = await acceptServerLogin(created.data);
          if (accepted.success && setAuthData) setAuthData(accepted.user);
        }
        setCreatedClinicId(clinicId);
      } catch (err) {
        setCardError(err.message || t('remaining.register.genericRetry'));
      } finally {
        setLoading(false);
      }
      return;
    }
    const clinicId = adminForm.clinicId.toLowerCase();
    try {
      if (!createdClinicRef.current) {
        // Klinika faqat karta isboti server tomonda tasdiqlangandan KEYIN yaratiladi.
        await precheckCard(bindMode, { clinicId, proof });
        await base44.clinic.createClinic(
          buildClinicPayload(clinicId, bindMode === 'live' ? 'click' : 'mock'),
          { name: 'Admin', username: adminForm.username, password: adminForm.password }
        );
        createdClinicRef.current = clinicId;
      }
      await attachCard(bindMode, { clinicId, proof, consentVersion });
      await finishRegistration(clinicId);
    } catch (err) {
      setCardError(err.message || t('remaining.register.genericRetry'));
    } finally {
      setLoading(false);
    }
  };

  const handleDoctorRegister = async (e) => {
    e.preventDefault();
    setError('');
    
    if (!doctorForm.clinicId || !doctorForm.fullName || !doctorForm.username || !doctorForm.password) {
      setError(t('login.fillAllFields'));
      return;
    }
    if (String(doctorForm.password).length < 8 || (SIGNUP_V3 && !/\d/.test(String(doctorForm.password)))) {
      setError(SIGNUP_V3 ? t('remaining.register.passwordNeedDigit') : t('remaining.register.passwordMin8'));
      return;
    }
    if (SIGNUP_V3 && clinicLookup.state !== 'found') {
      setError(t('remaining.register.clinicIdMissing'));
      return;
    }

    setLoading(true);
    try {
      // Server: klinika mavjud/faol, login band emas, rol majburan 'doctor'. Server yo'q bo'lsa eski yo'l.
      const { status, data } = await crmAuthApi('doctor-register', {
        method: 'POST',
        body: {
          clinic_id: doctorForm.clinicId.toLowerCase(),
          name: doctorForm.fullName,
          username: doctorForm.username,
          password: doctorForm.password,
          phone: doctorForm.phone,
          specialty: doctorForm.specialty,
          commission_rate: doctorForm.commission,
        },
      });
      if (status === 200 && data?.ok) {
        toast.success(t('remaining.register.doctorRegistered'));
        navigate('/login');
        return;
      }
      const known = {
        username_taken: t('remaining.register.loginTakenHere'),
        clinic_not_found: t('remaining.register.clinicNotFoundCheck'),
        clinic_inactive: t('remaining.register.clinicInactive'),
        subscription_expired: t('remaining.register.clinicSubExpired'),
        bad_username: t('remaining.register.loginCharset'),
        weak_password: t('remaining.register.passwordMin8'),
        plan_required: t('remaining.register.doctorNeedsPro'),
        missing_fields: t('login.fillAllFields'),
        too_many_requests: t('remaining.register.tooManySoonAscii'),
      };
      if (data?.error && known[data.error]) throw new Error(known[data.error]);
      throw new Error(t('remaining.register.doctorSignupIncomplete'));
    } catch (err) {
      setError(err.message || t('remaining.register.genericError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-start sm:items-center justify-center p-3 sm:p-6 relative overflow-hidden font-sans">
      <SignupMetaPixel />
      <div className="absolute -top-24 -left-24 w-96 h-96 bg-teal-500/5 rounded-full blur-3xl" />
      <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-teal-600/5 rounded-full blur-3xl" />

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-[480px] z-10 mt-4 sm:mt-0"
      >
        {/* Top nav */}
        <div className="mb-4 flex items-center justify-between">
          <Link to={fromLanding ? '/landing' : '/login'} className="flex items-center gap-1.5 text-slate-400 hover:text-teal-600 transition-colors font-bold text-xs group">
            <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
            {t('remaining.register.back')}
          </Link>
        </div>

        <div className="mb-5 flex flex-col items-center gap-2 text-center">
          <MyClinicLogoImage variant="light" className="h-14 w-auto" />
          {role !== 'doctor' && (
            <span className="rounded-full bg-teal-50 px-3 py-1 text-[11px] font-bold text-teal-700">
              {t('remaining.register.trialProBadge', { days: TRIAL_DAYS })}
            </span>
          )}
        </div>

        {!role && !googlePending ? (
          /* ── Role Selector ── */
          <div className="text-center">
            <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight mb-1.5 sm:mb-4">
              {t('remaining.register.registerTitle')}
            </h1>
            <div className="mb-6">
              <GoogleAuthButton
                mode="signup"
                onLinked={async (payload) => {
                  const accepted = await acceptServerLogin(payload);
                  if (!accepted.success) { setError(t('remaining.register.sessionFailed')); return; }
                  clearGooglePending();
                  setAuthData(accepted.user);
                  navigate('/');
                }}
                onComplete={(pending) => { setRole('admin'); setGooglePending(pending); }}
              />
            </div>
            <p className="text-slate-400 font-medium text-sm mb-6 sm:mb-10">
              {t('remaining.register.whoContinue')}
            </p>

            <div className="grid grid-cols-2 gap-3">
              <button 
                onClick={() => setRole('admin')}
                className="bg-white p-5 sm:p-8 rounded-2xl sm:rounded-[2.5rem] border-2 border-transparent hover:border-teal-500 shadow-xl shadow-slate-200/50 transition-all group text-left"
              >
                <div className="w-11 h-11 sm:w-14 sm:h-14 bg-teal-600 rounded-xl sm:rounded-2xl flex items-center justify-center mb-3 sm:mb-6 shadow-lg shadow-teal-200 transition-transform group-hover:scale-110">
                  <Building2 className="w-5 h-5 sm:w-8 sm:h-8 text-white" />
                </div>
                <h3 className="text-sm sm:text-xl font-black text-slate-900 mb-1">{t('remaining.register.clinicAdmin')}</h3>
                <p className="text-[10px] text-slate-400 font-bold leading-relaxed hidden sm:block">
                  {t('remaining.register.adminHint')}
                </p>
                <p className="text-[9px] text-slate-400 font-bold leading-relaxed sm:hidden">
                  {t('remaining.register.openClinic')}
                </p>
              </button>

              <button 
                onClick={() => setRole('doctor')}
                className="bg-white p-5 sm:p-8 rounded-2xl sm:rounded-[2.5rem] border-2 border-transparent hover:border-teal-500 shadow-xl shadow-slate-200/50 transition-all group text-left"
              >
                <div className="w-11 h-11 sm:w-14 sm:h-14 bg-teal-500 rounded-xl sm:rounded-2xl flex items-center justify-center mb-3 sm:mb-6 shadow-lg shadow-teal-200 transition-transform group-hover:scale-110">
                  <Stethoscope className="w-5 h-5 sm:w-8 sm:h-8 text-white" />
                </div>
                <h3 className="text-sm sm:text-xl font-black text-slate-900 mb-1">{t('remaining.register.doctor')}</h3>
                <p className="text-[10px] text-slate-400 font-bold leading-relaxed hidden sm:block">
                  {t('remaining.register.doctorHint')}
                </p>
                <p className="text-[9px] text-slate-400 font-bold leading-relaxed sm:hidden">
                  {t('remaining.register.joinClinic')}
                </p>
              </button>
            </div>
          </div>
        ) : (
          /* ── Form Card ── */
          <div className="bg-white rounded-2xl sm:rounded-[3rem] p-5 sm:p-10 shadow-2xl shadow-slate-200/60 border border-white">
            {/* Form header */}
            <div className="flex items-center gap-3 mb-5 sm:mb-8 sm:flex-col sm:text-center">
              <div className="w-10 h-10 sm:w-16 sm:h-16 bg-teal-600 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 sm:mx-auto">
                {role === 'admin'
                  ? <SettingsIcon className="w-5 h-5 sm:w-8 sm:h-8 text-white" />
                  : <UserPlus className="w-5 h-5 sm:w-8 sm:h-8 text-white" />
                }
              </div>
              <h2 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight sm:mt-4">
                {role === 'admin' ? t('remaining.register.ownerFormTitle') : t('remaining.register.doctorFormTitle')}
              </h2>
            </div>

            <AnimatePresence mode="wait">
              {error && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="mb-4 p-3 bg-rose-50 border border-rose-100 rounded-xl flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  <p className="text-xs font-bold text-rose-600">{error}</p>
                </motion.div>
              )}
            </AnimatePresence>

            {createdClinicId ? (
              <div className="space-y-3 text-center" data-testid="clinic-created">
                <h3 className="text-lg font-black text-slate-900">{t('remaining.register.clinicCreated')}</h3>
                <p className="text-sm font-semibold text-slate-500">{t('remaining.register.loginClinicId')}</p>
                <p className="rounded-xl bg-slate-50 px-3 py-3 text-lg font-black tracking-wide text-slate-900" data-testid="created-clinic-id">{createdClinicId}</p>
                <Button type="button" onClick={() => navigate('/login')} className="h-11 w-full rounded-xl bg-teal-600 font-black text-white">{t('remaining.register.toLogin')}</Button>
              </div>
            ) : role === 'admin' && step === 'card' ? (
              <CardBindingStep
                plan={selectedPlan}
                mode={bindMode}
                trialDays={TRIAL_DAYS}
                submitting={loading}
                submitError={cardError}
                authToken={signupToken}
                onBack={() => {
                  if (createdClinicRef.current) { setCardError(t('remaining.register.clinicAlreadyCreated')); return; }
                  setStep('form'); setCardError('');
                }}
                onComplete={handleCardComplete}
              />
            ) : googlePending ? (
              <GoogleSignupFinish
                pending={googlePending}
                plan={selectedPlan.id}
                signupV3={SIGNUP_V3}
                onNeedsCard={(draft) => {
                  setGoogleDraft(draft);
                  setSignupSource('google');
                  setSignupToken(draft.signupToken);
                  setRole('admin');
                  setStep('card');
                  getBindingStatus().then((status) => setBindMode(status.mode === 'live' ? 'live' : 'mock'));
                }}
                onDone={async (payload) => {
                  reportSignupComplete({ plan: explicitPlan });
                  const accepted = await acceptServerLogin(payload);
                  if (!accepted.success) { setError(t('remaining.register.sessionFailed')); return; }
                  clearGooglePending();
                  setAuthData(accepted.user);
                  navigate('/');
                }}
              />
            ) : role === 'admin' ? (
              <form onSubmit={handleAdminRegister} className="space-y-3">
                <div className="space-y-1">
                  <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400 ml-1">{t('remaining.register.clinicName')}</Label>
                  <Input 
                    placeholder={t('remaining.register.clinicNamePh')} 
                    value={adminForm.clinicName}
                    aria-invalid={!!fieldErrors.clinicName}
                    onChange={e => { const v = e.target.value; setFieldErrors((prev) => ({ ...prev, clinicName: '' })); setAdminForm(f => ({ ...f, clinicName: v, clinicId: slugEdited ? f.clinicId : slugifyClinic(v) })); }}
                    className="h-10 sm:h-12 border-none bg-slate-50 rounded-xl font-semibold text-sm"
                  />
                  {fieldErrors.clinicName && <p className="ml-1 text-[11px] font-semibold text-rose-600">{fieldErrors.clinicName}</p>}
                </div>
                {SIGNUP_V3 && (
                  <div className="space-y-1">
                    <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400 ml-1">{t('remaining.register.fullName')}</Label>
                    <Input
                      value={ownerName}
                      onChange={(e) => { setFieldErrors((prev) => ({ ...prev, ownerName: '' })); setOwnerName(e.target.value); }}
                      className="h-10 sm:h-12 border-none bg-slate-50 rounded-xl font-semibold text-sm"
                    />
                    {fieldErrors.ownerName && <p className="ml-1 text-[11px] font-semibold text-rose-600">{fieldErrors.ownerName}</p>}
                  </div>
                )}
                {SIGNUP_V3 && (
                  <div className="space-y-1">
                    <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400 ml-1">{t('remaining.register.city')}</Label>
                    <select value={city} onChange={(e) => setCity(e.target.value)} className="h-10 sm:h-12 w-full rounded-xl border-none bg-slate-50 px-3 text-sm font-semibold">
                      <option value="">{t('remaining.register.notSelected')}</option>
                      {UZ_CITIES.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </div>
                )}
                <div className="space-y-1">
                  <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400 ml-1">{t('remaining.register.phoneHelp')}</Label>
                  <Input 
                    type="tel"
                    inputMode="tel"
                    required
                    placeholder="+998 90 123 45 67" 
                    value={adminForm.phone}
                    data-testid="register-phone"
                    aria-invalid={!!fieldErrors.phone}
                    onChange={e => { setFieldErrors((prev) => ({ ...prev, phone: '' })); setAdminForm({...adminForm, phone: readPhoneMaskChange(adminForm.phone, e)}); }}
                    className="h-10 sm:h-12 border-none bg-slate-50 rounded-xl font-semibold text-sm"
                  />
                  {fieldErrors.phone && <p className="ml-1 text-[11px] font-semibold text-rose-600">{fieldErrors.phone}</p>}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400 ml-1">{t('remaining.register.login')}</Label>
                    <Input 
                      placeholder={loginPlaceholder()}
                      value={adminForm.username}
                      aria-invalid={!!fieldErrors.username}
                      onChange={e => { setFieldErrors((prev) => ({ ...prev, username: '' })); setAdminForm({...adminForm, username: e.target.value}); }}
                      className="h-10 sm:h-12 border-none bg-slate-50 rounded-xl font-semibold text-sm"
                    />
                    {fieldErrors.username && <p className="ml-1 text-[11px] font-semibold text-rose-600">{fieldErrors.username}</p>}
                  </div>
                  <div className="space-y-1">
                    <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400 ml-1">{t('remaining.register.password')}</Label>
                    <PasswordInput
                      placeholder="••••••" 
                      value={adminForm.password}
                      aria-invalid={!!fieldErrors.password}
                      onChange={e => { setFieldErrors((prev) => ({ ...prev, password: '' })); setAdminForm({...adminForm, password: e.target.value}); }}
                      className="h-10 sm:h-12 border-none bg-slate-50 rounded-xl font-semibold text-sm"
                    />
                    {fieldErrors.password && <p className="ml-1 text-[11px] font-semibold text-rose-600">{fieldErrors.password}</p>}
                  </div>
                </div>
                <Button
                  disabled={loading}
                  className="w-full h-11 sm:h-14 bg-teal-600 hover:bg-teal-700 text-white rounded-xl sm:rounded-2xl font-black uppercase tracking-widest mt-2 text-xs sm:text-sm"
                >
                  {loading ? <Loader2 className="animate-spin w-4 h-4" /> : (bindingWanted ? t('remaining.register.continue') : t('remaining.register.startFree', { days: TRIAL_DAYS }))}
                </Button>
                {SIGNUP_V3 && (
                  <label className="flex items-start gap-2 text-[12px] font-semibold text-slate-600">
                    <input type="checkbox" checked={termsOk} onChange={(e) => { setTermsOk(e.target.checked); setFieldErrors((prev) => ({ ...prev, terms: '' })); }} className="mt-0.5 h-4 w-4 accent-teal-600" />
                    <span>{t('remaining.register.consent')}</span>
                  </label>
                )}
                {fieldErrors.terms && <p className="text-[11px] font-semibold text-rose-600">{fieldErrors.terms}</p>}
                {!bindingWanted && (
                  <p className="text-center text-[11.5px] font-medium text-slate-500 leading-snug" data-testid="register-no-card">
                    {t('remaining.register.noCard', { days: TRIAL_DAYS })}
                  </p>
                )}
              </form>
            ) : (
              <form onSubmit={handleDoctorRegister} className="space-y-3">
                <div className="space-y-1">
                  <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400 ml-1">{t('remaining.register.clinicId')}</Label>
                  <Input 
                    placeholder={t('remaining.register.clinicIdPh')} 
                    value={doctorForm.clinicId}
                    onChange={e => { setClinicLookup({ state: '', name: '' }); setDoctorForm({...doctorForm, clinicId: e.target.value}); }}
                    className="h-10 sm:h-12 border-none bg-slate-50 rounded-xl font-semibold text-sm"
                  />
                  {SIGNUP_V3 && clinicLookup.state === 'found' && <p className="ml-1 text-[11px] font-semibold text-emerald-700">{t('remaining.register.clinicFound', { name: clinicLookup.name })}</p>}
                  {SIGNUP_V3 && clinicLookup.state === 'missing' && <p className="ml-1 text-[11px] font-semibold text-rose-600">{t('remaining.register.clinicIdMissing')}</p>}
                </div>
                <div className="space-y-1">
                  <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400 ml-1">{t('remaining.register.fullNameYours')}</Label>
                  <Input 
                    placeholder="Dr. Karimov" 
                    value={doctorForm.fullName}
                    onChange={e => setDoctorForm({...doctorForm, fullName: e.target.value})}
                    className="h-10 sm:h-12 border-none bg-slate-50 rounded-xl font-semibold text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400 ml-1">{t('remaining.register.phone')}</Label>
                    <Input 
                      placeholder="+998" 
                      value={doctorForm.phone}
                      onChange={e => setDoctorForm({...doctorForm, phone: e.target.value})}
                      className="h-10 sm:h-12 border-none bg-slate-50 rounded-xl font-semibold text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400 ml-1">{t('remaining.register.specialty')}</Label>
                    <Input 
                      placeholder="Ortodont" 
                      value={doctorForm.specialty}
                      onChange={e => setDoctorForm({...doctorForm, specialty: e.target.value})}
                      className="h-10 sm:h-12 border-none bg-slate-50 rounded-xl font-semibold text-sm"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400 ml-1">{t('remaining.register.login')}</Label>
                    <Input 
                      placeholder="dr_karim" 
                      value={doctorForm.username}
                      onChange={e => setDoctorForm({...doctorForm, username: e.target.value})}
                      className="h-10 sm:h-12 border-none bg-slate-50 rounded-xl font-semibold text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400 ml-1">{t('remaining.register.password')}</Label>
                    <PasswordInput
                      placeholder="••••••" 
                      value={doctorForm.password}
                      onChange={e => setDoctorForm({...doctorForm, password: e.target.value})}
                      className="h-10 sm:h-12 border-none bg-slate-50 rounded-xl font-semibold text-sm"
                    />
                  </div>
                </div>
                <Button
                  disabled={loading}
                  className="w-full h-11 sm:h-14 bg-teal-600 hover:bg-teal-700 text-white rounded-xl sm:rounded-2xl font-black uppercase tracking-widest mt-2 text-xs sm:text-sm"
                >
                  {loading ? <Loader2 className="animate-spin w-4 h-4" /> : t('remaining.register.registerSubmit')}
                </Button>
              </form>
            )}
          </div>
        )}

        <p className="mt-5 text-center text-[13px] font-medium text-slate-500">
          {t('remaining.register.haveAccount')}{' '}
          <Link to="/login" className="font-bold text-teal-600 hover:text-teal-700" data-testid="register-login-link">{t('remaining.register.signIn')}</Link>
        </p>
        <p className="mt-3 text-center text-[11.5px] font-medium text-slate-400">
          {t('remaining.register.dataProtected')}{' '}
          <a href="https://t.me/dentist_shaxin" target="_blank" rel="noopener noreferrer" className="font-semibold text-teal-600 hover:text-teal-700">
            {t('remaining.register.helpTelegram')}
          </a>
        </p>
        <p className="mt-2 flex items-center justify-center gap-3 text-[11px] font-semibold text-slate-400">
          <Link to="/privacy" className="hover:text-teal-600">{t('remaining.register.privacy')}</Link>
          <span aria-hidden="true">·</span>
          <Link to="/terms" className="hover:text-teal-600">{t('remaining.register.terms')}</Link>
        </p>
      </motion.div>
    </div>
  );
}
