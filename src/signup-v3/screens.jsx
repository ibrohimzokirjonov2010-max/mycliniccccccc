import { useEffect, useRef, useState } from 'react';
import {
  Building2, Check, ChevronDown, ChevronRight, ChevronUp, Clock, Copy, CreditCard, Headphones, Info, Lock, MapPin, RefreshCw, Send, Share2,
  Shield, Stethoscope, User, UserPlus, Users, X,
} from 'lucide-react';
import {
  AccountLine, Field, GoogleMark, Help, PasswordInput, PhoneInput, Primary, Question, RoleCard, Screen, TextInput,
} from './ui';
import { gatedPlanBullets, planBulletWindow, togglePlanDetails } from './planBullets';
import { GOOGLE_ROLE_HINT } from '@/lib/googleGsi';
import { CITIES, PLANS, SPECIALTIES, formatPhone, money, passwordRules, planById } from './validate';
import { useTranslation } from '@/i18n/LanguageContext';

function Steps({ current }) {
  const { t } = useTranslation();
  const steps = [t('signup.stepRole'), t('signup.stepDetails'), t('signup.stepReady')];
  return (
    <ol className="ev3-steps3" aria-label={t('signup.steps')}>
      {steps.map((label, index) => {
        const n = index + 1;
        const state = n === current ? 'on' : n < current ? 'done' : '';
        return <li key={label} className={state}><span>{n}</span>{label}</li>;
      })}
    </ol>
  );
}

const CANCEL_TEXT = "Karta bog'lanadi. Sinov tugaguncha qo'llab-quvvatlash orqali bekor qilish mumkin.";

function GoogleFace() {
  const { t } = useTranslation();
  return (
    <>
      <GoogleMark />
      {t('signup.google')}
    </>
  );
}

function Foot({ onLogin, onRegister, onHelp, hasAccount }) {
  const { t } = useTranslation();
  return (
    <div className="ev3-footwrap">
      {hasAccount ? (
        <AccountLine prompt={t('signup.hasAccount')} action={t('signup.login')} onClick={onLogin} />
      ) : (
        <AccountLine prompt={t('signup.noAccount')} action={t('signup.register')} onClick={onRegister} />
      )}
      <Help onClick={onHelp} />
    </div>
  );
}
Foot.ev3Foot = true;

export function SplashScreen() {
  const { t } = useTranslation();
  return (
    <Screen title="EvroDent CRM">
      <p className="ev3-sub">{t('signup.loading')}</p>
    </Screen>
  );
}

export function LoginScreen({ form, set, error, busy, onSubmit, onForgot, onRegister, onHelp, onTip, onGoogle, onBack, google }) {
  const { t } = useTranslation();
  return (
    <Screen title={t('signup.login')} subtitle={t('signup.loginSubtitle')} onBack={onBack}>
      <form className="ev3-body" onSubmit={onSubmit}>
        <Field label={t('signup.clinicId')} required error={error} extra={<Question label={t('signup.clinicIdHint')} onClick={onTip} />}>
          <TextInput name="clinicId" value={form.clinicId} onChange={(v) => set({ clinicId: v })} placeholder="smile-dent" autoComplete="organization" bad={!!error} icon={<Building2 size={18} color="#5b6577" />} />
        </Field>
        <Field label={t('signup.username')} required>
          <TextInput name="username" value={form.username} onChange={(v) => set({ username: v })} placeholder={t('signup.usernamePlaceholder')} autoComplete="username" icon={<User size={18} color="#5b6577" />} />
        </Field>
        <Field label={t('signup.password')} required>
          <PasswordInput value={form.password} onChange={(v) => set({ password: v })} />
        </Field>
        <div className="ev3-row">
          <button type="button" className="ev3-check" onClick={() => set({ remember: !form.remember })}>
            <span className={`ev3-box${form.remember ? ' on' : ''}`}>{form.remember ? <Check size={14} /> : null}</span>
            {t('signup.remember')}
          </button>
          <button type="button" className="ev3-link" onClick={onForgot}>{t('signup.forgot')}</button>
        </div>
        {form.tip ? <p className="ev3-note">{t('signup.clinicIdHint')}</p> : null}
        <Primary type="submit">{busy ? <span className="ev3-spin" aria-hidden="true" /> : <span className="ev3-btnrow">{t('signup.login')} <ChevronRight size={18} /></span>}</Primary>
        <div className="ev3-or">{t('signup.or')}</div>
        {google || <button type="button" className="ev3-google" onClick={onGoogle}><GoogleFace /></button>}
      </form>
      <Foot onRegister={onRegister} onHelp={onHelp} />
    </Screen>
  );
}

export function RoleScreen({ role, onRole, onNext, onLogin, onHelp, onGoogle, onBack, google, notice, roleNudge = false }) {
  const rolesRef = useRef(null);
  useEffect(() => {
    if (!roleNudge) return undefined;
    const node = rolesRef.current;
    node?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    node?.querySelector?.('button')?.focus?.();
    return undefined;
  }, [roleNudge]);
  return (
    <Screen title="Ro'yxatdan o'tish" subtitle="1-qadam: o'zingizga mos rolni tanlang" onBack={onBack} layout="roles">
      <Steps current={1} />
      <p className="ev3-h2">Kim sifatida ro'yxatdan o'tasiz?</p>
      <div ref={rolesRef} className={`ev3-roles${roleNudge ? ' nudge' : ''}`}>
        <RoleCard title="Klinika egasi" text="Yangi klinika ochish" selected={role === 'owner'} onClick={() => onRole('owner')} icon={<Building2 size={18} />} />
        <RoleCard title="Shifokor yoki xodim" text="Mavjud klinikaga qo'shilish" selected={role === 'staff'} onClick={() => onRole('staff')} icon={<Stethoscope size={18} />} />
      </div>
      <div className="ev3-ban"><span className="ev3-ban-ic"><Clock size={18} /></span><div><b>14 kunlik bepul sinov</b><span>Klinika egalari uchun barcha tariflarda</span></div></div>
      <Primary disabled={!role} onClick={onNext}><span className="ev3-btnrow">Davom etish <ChevronRight size={18} /></span></Primary>
      {!role ? <p className="ev3-why">Davom etish uchun rolni tanlang</p> : null}
      <div className="ev3-or">yoki</div>
      {google || (
        <button type="button" className={`ev3-google${!role ? ' dis need-role' : ''}`} onClick={onGoogle}>
          <GoogleFace />
        </button>
      )}
      {!role ? <p className="ev3-why">{GOOGLE_ROLE_HINT}</p> : null}
      {notice ? <p className="ev3-err" role="alert">{notice}</p> : null}
      <Foot hasAccount onLogin={onLogin} onHelp={onHelp} />
    </Screen>
  );
}

export function OwnerScreen({ form, errors, set, onSubmit, onRole, onLogin, onHelp, onGoogle, onBack, google, googleMode = false, banner, busy = false }) {
  return (
    <Screen title="Ro'yxatdan o'tish" subtitle="Klinikangizni tez ulang" onBack={onBack} layout="wide">
      <Steps current={2} />
      <div className="ev3-chips">
        <div className="ev3-chip">Klinika egasi <button type="button" onClick={onRole}>O'zgartirish</button></div>
        <span className="ev3-trial"><Clock size={14} /> 14 kun bepul</span>
      </div>
      <form className="ev3-body ev3-ownerform" onSubmit={onSubmit}>
        {banner ? <p className="ev3-err" role="alert">{banner}</p> : null}
        <Field label="Klinika nomi" required error={errors.clinicName}>
          <TextInput name="clinicName" value={form.clinicName} onChange={(v) => set({ clinicName: v })} placeholder="Klinikangiz nomi" bad={!!errors.clinicName} icon={<Building2 size={18} color="#5b6577" />} />
        </Field>
        <Field label="Ism familiya" required error={errors.name}>
          <TextInput name="name" value={form.name} onChange={(v) => set({ name: v })} placeholder="Ism va familiyangiz" bad={!!errors.name} icon={<User size={18} color="#5b6577" />} />
        </Field>
        <Field label="Telefon raqami" required error={errors.phone}>
          <PhoneInput value={form.phone} onChange={(v) => set({ phone: formatPhone(v) })} bad={!!errors.phone} />
        </Field>
        <Field label="Shahar / viloyat" extra={<span style={{ color: '#5b6577', fontWeight: 500 }}>(ixtiyoriy)</span>} error={errors.city}>
          <div className="ev3-input">
            <MapPin size={18} color="#5b6577" />
            <select aria-label="Shahar / viloyat" value={form.city} onChange={(event) => set({ city: event.target.value })}>
              <option value="">Tanlang</option>
              {CITIES.map((city) => <option key={city} value={city}>{city}</option>)}
            </select>
          </div>
        </Field>
        {googleMode ? null : (
          <div className="ev3-pair">
            <Field label="Foydalanuvchi nomi" required error={errors.username}>
              <TextInput name="username" value={form.username} onChange={(v) => set({ username: v.toLowerCase() })} placeholder="dilshod.k" autoComplete="username" bad={!!errors.username} icon={<User size={18} color="#5b6577" />} />
            </Field>
            <Field label="Parol" required error={errors.password}>
              <PasswordInput name="new-password" value={form.password} onChange={(v) => set({ password: v })} placeholder="8+ belgi" bad={!!errors.password} />
            </Field>
          </div>
        )}
        <button type="button" className="ev3-check" onClick={() => set({ consent: !form.consent })}>
          <span className={`ev3-box${form.consent ? ' on' : ''}`}>{form.consent ? <Check size={14} /> : null}</span>
          <span>Foydalanish shartlari va Maxfiylik siyosatiga roziman</span>
        </button>
        {errors.consent ? <p className="ev3-err">{errors.consent}</p> : null}
        <Primary type="submit" disabled={busy}>{busy ? 'Tekshirilmoqda…' : "Ro'yxatdan o'tish"}</Primary>
        {googleMode ? null : (
          <>
            <div className="ev3-or">yoki</div>
            {google || <button type="button" className="ev3-google" onClick={onGoogle}><GoogleFace /></button>}
          </>
        )}
      </form>
      <Foot hasAccount onLogin={onLogin} onHelp={onHelp} />
    </Screen>
  );
}

export function DoctorScreen({ form, errors, lookup, set, onSubmit, onRole, onLogin, onHelp, onMissing, onBack }) {
  return (
    <Screen title="Ro'yxatdan o'tish" subtitle="Mavjud klinikaga qo'shiling" onBack={onBack} layout="wide" dock>
      <Steps current={2} />
      <div className="ev3-chip"><Stethoscope size={16} /> Shifokor yoki xodim <button type="button" onClick={onRole}>O'zgartirish</button></div>
      <form className="ev3-body" onSubmit={onSubmit}>
        <Field
          label="Klinika ID"
          required
          error={errors.clinicId || (lookup === 'missing' ? 'Bunday Klinika ID topilmadi' : '')}
          ok={lookup === 'found' ? `Klinika topildi: ${form.clinicName}` : ''}
          extra={(
            <>
              <Question label="Klinika ID ni administratoringizdan so'rang" onClick={() => set({ tip: !form.tip })} />
              <button type="button" className="ev3-link ev3-inline" onClick={onMissing}>Klinika ID'm yo'q</button>
            </>
          )}
        >
          <TextInput
            name="clinicId"
            value={form.clinicId}
            onChange={(v) => set({ clinicId: v, clinicName: '' })}
            placeholder="smile-dent"
            bad={lookup === 'missing'}
            good={lookup === 'found'}
            icon={<Building2 size={18} color="#5b6577" />}
            suffix={lookup === 'found' ? <Check size={18} color="#12B76A" /> : null}
          />
        </Field>
        {form.sheet ? (
          <div className="ev3-sheet">
            Klinika ID'ni klinika administratoringizdan so'rang.
            <button type="button" className="ev3-link" onClick={onRole}>Klinika ochish</button>
          </div>
        ) : null}
        <Field label="Ism familiya" required error={errors.name}>
          <TextInput value={form.name} onChange={(v) => set({ name: v })} placeholder="Ism va familiyangiz" bad={!!errors.name} icon={<User size={18} color="#5b6577" />} />
        </Field>
        <Field label="Telefon raqami" required error={errors.phone}>
          <PhoneInput value={form.phone} onChange={(v) => set({ phone: formatPhone(v) })} bad={!!errors.phone} />
        </Field>
        <Field label="Mutaxassislik" required error={errors.specialty}>
          <div className="ev3-input">
            <select aria-label="Mutaxassislik" value={form.specialty} onChange={(event) => set({ specialty: event.target.value })}>
              <option value="">Tanlang</option>
              {SPECIALTIES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
        </Field>
        {form.specialty === 'boshqa' ? (
          <Field label="Boshqa mutaxassislik" required error={errors.specialtyOther}>
            <TextInput value={form.specialtyOther} onChange={(v) => set({ specialtyOther: v })} placeholder="Yozing" />
          </Field>
        ) : null}
        <div className="ev3-pair">
          <Field label="Foydalanuvchi nomi" required error={errors.username}>
            <TextInput value={form.username} onChange={(v) => set({ username: v.toLowerCase() })} placeholder="aziza.r" bad={!!errors.username} icon={<User size={18} color="#5b6577" />} />
          </Field>
          <Field label="Parol" required error={errors.password}>
            <PasswordInput value={form.password} onChange={(v) => set({ password: v })} placeholder="8+ belgi" bad={!!errors.password} />
          </Field>
        </div>
        <div className="ev3-dock">
          {lookup !== 'found' ? <p className="ev3-why">Klinika topilmaguncha so'rov yuborilmaydi</p> : null}
          <Primary type="submit" disabled={lookup !== 'found'}>So'rov yuborish</Primary>
        </div>
      </form>
      <Foot hasAccount onLogin={onLogin} onHelp={onHelp} />
    </Screen>
  );
}

export function TariffScreen({ plan, onPlan, onNext, onLater, onBack }) {
  const [open, setOpen] = useState({});
  return (
    <Screen title="Tarifni tanlang" subtitle="Klinikangiz ehtiyojiga mos tarifni tanlang" onBack={onBack} layout="plans" dock>
      <div className="ev3-ban"><Clock size={18} color="#b54708" /><div><b>14 kunlik bepul sinov</b><span>Bugun pul yechilmaydi. Birinchi to'lov 14 kundan keyin.</span></div></div>
      <div className="ev3-plans">
      {PLANS.map((item) => {
        const bullets = gatedPlanBullets(item.id);
        const expanded = !!open[item.id];
        const windowed = planBulletWindow(bullets, expanded);
        const listId = `plan-features-${item.id}`;
        return (
          <div key={item.id} className={`ev3-plan${plan === item.id ? ' on' : ''}`}>
            <button type="button" className="ev3-plan-hit" aria-pressed={plan === item.id} onClick={() => onPlan(item.id)}>
              {item.popular ? <span className="ev3-pop">Eng ommabop</span> : null}
              <span className="ph">
                <span className="ev3-radio" style={plan === item.id ? { border: '7px solid #1d64f2' } : undefined} />
                <span><h3>{item.name}</h3><p className="blurb">{item.blurb}</p></span>
                <span className="price"><b>{money(item.price)}</b><span>so'm/oy</span></span>
              </span>
            </button>
            <ul id={listId}>
              {item.id !== 'basic' ? <li className="ev3-plan-inherit">{item.id === 'pro' ? "Basic'dagi hammasi" : "Pro'dagi hammasi"}</li> : null}
              {windowed.shown.map((feature) => <li key={feature}>✓ {feature}</li>)}
            </ul>
            {windowed.canToggle ? (
              <button
                type="button"
                className="ev3-plan-more"
                aria-expanded={expanded}
                aria-controls={listId}
                onClick={(event) => togglePlanDetails(event, item.id, setOpen)}
              >
                {expanded ? 'Yashirish' : `Barchasini ko'rish (+${windowed.hiddenCount})`}
                {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
            ) : null}
          </div>
        );
      })}
      </div>
      <div className="ev3-dock"><Primary onClick={onNext}><span className="ev3-btnrow">{planById(plan).name} bilan davom etish <ChevronRight size={18} /></span></Primary></div>
      <button type="button" className="ev3-link" style={{ alignSelf: 'center' }} onClick={onLater}>Keyinroq tanlash</button>
    </Screen>
  );
}

function PaySoon({ name, note }) {
  return (
    <button type="button" className="ev3-pay soon" disabled>
      <span className="ev3-pay-mark">{name}</span>
      <span><b>{name}</b><span className="sub">{note}</span></span>
      <em>Tez kunda</em>
    </button>
  );
}

export function OrderScreen({ plan, until, consent, onConsent, onEdit, onNext, onBack, onHelp }) {
  const chosen = planById(plan);
  return (
    <Screen title="To'lovni tasdiqlash" subtitle="Tarif va karta ulashni tekshiring" onBack={onBack} layout="pay" dock>
      <div className="ev3-cardx">
        <div className="ev3-kv"><b>{chosen.name}</b><button type="button" className="ev3-link" onClick={onEdit}>O'zgartirish</button></div>
        <p className="ev3-sub" style={{ textAlign: 'left' }}>{chosen.blurb}</p>
        <div className="ev3-kv"><span>Keyingi to'lov</span><b>{money(chosen.price)} so'm/oy</b></div>
        <div className="ev3-trialrow"><span>Bepul sinov</span><b>14 kun — {until} gacha</b></div>
      </div>
      <p className="ev3-kicker">To'lov usulini tanlang</p>
      <div className="ev3-pay on">
        <span className="ev3-pay-mark">Click</span>
        <span><b>Click orqali to'lash</b><span className="sub">Bank kartasi, Humo, Uzcard</span></span>
        <span className="ev3-radio" />
      </div>
      <PaySoon name="Payme" note="Bank kartasi bilan" />
      <PaySoon name="Uzum" note="Uzum hamyoningiz bilan" />
      <PaySoon name="Paynet" note="To'lov terminali yoki ilova orqali" />
      <button type="button" className="ev3-check" onClick={() => onConsent(!consent)}>
        <span className={`ev3-box${consent ? ' on' : ''}`}>{consent ? <Check size={14} /> : null}</span>
        <span>Foydalanish shartlari, Maxfiylik siyosati va har oylik avtomatik to'lovga roziman</span>
      </button>
      <div className="ev3-free">
        <b>Bugun pul yechilmaydi</b>
        <span>Birinchi to'lov {until} sanada — {money(chosen.price)} so'm.</span>
      </div>
      <p className="ev3-cancel">{CANCEL_TEXT}</p>
      <div className="ev3-dock"><Primary disabled={!consent} onClick={onNext}><span className="ev3-btnrow">To'lovni amalga oshirish <ChevronRight size={18} /></span></Primary></div>
      {!consent ? <p className="ev3-why">Davom etish uchun shartlarga rozilik bildiring</p> : null}
      <p className="ev3-secure"><Shield size={16} /> Xavfsiz to'lov</p>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function CardScreen({ form, errors, set, onSubmit, onBack, onHelp, busy, plan = 'pro', until = '' }) {
  const chosen = planById(plan);
  return (
    <Screen title="Kartani ulash" subtitle="Bepul sinovni boshlash uchun kartangizni ulang" onBack={onBack} layout="pay">
      <p className="ev3-kicker">TARIF</p>
      <div className="ev3-cardx">
        <div className="ev3-kv"><span>Tarif</span><b>{chosen.name}</b></div>
        <div className="ev3-kv"><span>Bepul sinov</span><b>14 kun{until ? ` · ${until} gacha` : ''}</b></div>
        <div className="ev3-kv"><span>Keyingi to'lov</span><b>{money(chosen.price)} so'm/oy</b></div>
      </div>
      <form className="ev3-body" onSubmit={onSubmit}>
        <Field label="Karta raqami" required error={errors.card}>
          <TextInput inputMode="numeric" autoComplete="cc-number" value={form.card} onChange={(v) => set({ card: v })} placeholder="0000 0000 0000 0000" bad={!!errors.card} icon={<CreditCard size={18} color="#5b6577" />} />
        </Field>
        <Field label="Amal qilish muddati" required error={errors.expiry}>
          <TextInput inputMode="numeric" autoComplete="cc-exp" value={form.expiry} onChange={(v) => set({ expiry: v })} placeholder="OO/YY" bad={!!errors.expiry} />
        </Field>
        <p className="ev3-sub" style={{ textAlign: 'left' }}>Uzcard / Humo kartasi — Click orqali xavfsiz ulanadi</p>
        <div className="ev3-free">
          <b>Bugun pul yechilmaydi</b>
          <span>14 kunlik bepul sinov davomida to'lov olinmaydi. Birinchi to'lov {until || '14 kundan keyin'} sanada — {money(chosen.price)} so'm.</span>
        </div>
        <p className="ev3-cancel">{CANCEL_TEXT}</p>
        <Primary type="submit" disabled={busy}><span className="ev3-btn-wrap">Kartani ulash va sinovni boshlash</span></Primary>
        <p className="ev3-secure"><Shield size={16} /> Xavfsiz to'lov</p>
      </form>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function SmsScreen({ digits, phoneMask, seconds, error, onDigit, onResend, onSubmit, onBack, onHelp }) {
  return (
    <Screen title="SMS kodni kiriting" onBack={onBack}>
      <div className="ev3-big" style={{ width: 72, height: 72, background: '#e8f6f8', color: '#0e7a8b' }}><Send size={34} /></div>
      <h2 className="ev3-h2">Tasdiqlash kodi</h2>
      <p className="ev3-sub">Click {phoneMask || '+998 •• ••• •• 67'} raqamiga kod yubordi</p>
      <div className="ev3-otp">
        {digits.map((digit, index) => (
          <input
            key={index}
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            maxLength={1}
            value={digit}
            aria-label={`Kod raqami ${index + 1}`}
            onChange={(event) => onDigit(index, event.target.value)}
          />
        ))}
      </div>
      {error ? <p className="ev3-err">{error}</p> : null}
      <div className="ev3-center">
        <button type="button" className="ev3-link" disabled={seconds > 0} onClick={onResend}>
          <Send size={16} />
          {seconds > 0 ? `Qayta yuborish (0:${String(seconds).padStart(2, '0')})` : 'Qayta yuborish'}
        </button>
      </div>
      <Primary disabled={digits.join('').length < 6} onClick={onSubmit}>Tasdiqlash</Primary>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function TrialScreen({ plan, until, amount, mask, onNext }) {
  const chosen = planById(plan);
  return (
    <Screen title="Bepul sinov">
      <div className="ev3-big" style={{ background: '#e8f6f8', color: '#067647' }}><Check size={42} /></div>
      <h2 className="ev3-h2">Sinov boshlandi</h2>
      <p className="ev3-sub">Tarif faollashtirildi · karta ulandi</p>
      <div className="ev3-cardx">
        <div className="ev3-kv"><span>Tarif</span><b>{chosen.name}</b></div>
        <div className="ev3-kv"><span>Birinchi yechish sanasi</span><b>{until}</b></div>
        <div className="ev3-kv"><span>Summa</span><b>{money(amount)} so'm/oy</b></div>
        <div className="ev3-kv"><span>Ulangan karta</span><b>Click · {mask || '•••• 0000'}</b></div>
      </div>
      <Primary onClick={onNext}>Davom etish</Primary>
    </Screen>
  );
}

export function CardErrorScreen({ plan, onRetry, onHelp, onLater }) {
  return (
    <Screen title="Karta ulash">
      <div className="ev3-big" style={{ background: '#feeceb', color: '#d92d20' }}><X size={42} /></div>
      <h2 className="ev3-h2">Karta ulanmadi</h2>
      <p className="ev3-sub">Kod noto'g'ri kiritildi yoki bu kartani ulab bo'lmadi. Kodni qayta kiriting yoki boshqa karta bilan urinib ko'ring.</p>
      <div className="ev3-cardx">
        <div className="ev3-kv"><span>Tarif</span><b>{planById(plan).name}</b></div>
        <div className="ev3-kv"><span>Bepul sinov</span><b>Karta ulangach boshlanadi</b></div>
      </div>
      <Primary onClick={onRetry}><span className="ev3-btnrow"><RefreshCw size={18} /> Qayta urinish</span></Primary>
      <button type="button" className="ev3-outline" onClick={onHelp}><span className="ev3-btnrow">Yordam</span></button>
      <div className="ev3-center"><button type="button" className="ev3-link" onClick={onLater}>Tarifni keyinroq tanlash</button></div>
    </Screen>
  );
}

export function CreatedScreen({ clinicId, onCopy, onShare, onDash, onInvite }) {
  return (
    <Screen title="Klinika yaratildi">
      <div className="ev3-big" style={{ width: 72, height: 72, background: '#e8f6f8', color: '#0e7a8b' }}><Check size={36} /></div>
      <h2 className="ev3-h2">Klinikangiz yaratildi</h2>
      <p className="ev3-sub">Klinika ID'ni shifokorlaringizga yuboring</p>
      <div className="ev3-id">
        <span>Klinika ID</span>
        <strong>{clinicId || '—'}</strong>
        <div className="ev3-actions">
          <button type="button" onClick={onCopy}><span className="ev3-btnrow"><Copy size={16} /> Nusxalash</span></button>
          <button type="button" onClick={onShare}><span className="ev3-btnrow"><Share2 size={16} /> Ulashish</span></button>
        </div>
      </div>
      <div className="ev3-center">
        <button type="button" className="ev3-link" onClick={onInvite}><span className="ev3-btnrow"><UserPlus size={16} /> Shifokorlarni taklif qilish</span></button>
      </div>
      <div className="ev3-steps">
        <div><em>1</em>Shifokor qo'shish<ChevronRight size={18} /></div>
        <div><em>2</em>Birinchi qabulni yozish<ChevronRight size={18} /></div>
        <div><em>3</em>Kassani sozlash<ChevronRight size={18} /></div>
      </div>
      <Primary onClick={onDash}>Boshqaruv paneliga o'tish</Primary>
    </Screen>
  );
}

export function PendingScreen({ clinicId, clinicName, onCheck, onChange, onLogin }) {
  return (
    <Screen title="So'rov yuborildi">
      <div className="ev3-big" style={{ width: 72, height: 72, background: '#fff4e0', color: '#b54708' }}><Clock size={36} /></div>
      <h2 className="ev3-h2">So'rov yuborildi</h2>
      <p className="ev3-sub">Klinika administratori so'rovingizni ko'rib chiqadi</p>
      <div className="ev3-cardx" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span className="ev3-mini"><Building2 size={20} /></span>
        <span><span className="ev3-sub" style={{ textAlign: 'left', display: 'block' }}>Klinika · {clinicId}</span><b>{clinicName}</b></span>
      </div>
      <p className="ev3-sub" style={{ textAlign: 'left' }}>KEYIN NIMA BO'LADI</p>
      <div className="ev3-steps">
        <div><em>1</em>Administrator so'rovni tasdiqlaydi</div>
        <div><em>2</em>Hisobingiz faollashadi</div>
        <div><em>3</em>Klinika ID, login va parol bilan kirasiz</div>
      </div>
      <Primary onClick={onCheck}><span className="ev3-btnrow"><RefreshCw size={18} /> Holatni tekshirish</span></Primary>
      <button type="button" className="ev3-outline" onClick={onChange}>Klinika ID'ni o'zgartirish</button>
      <div className="ev3-center"><button type="button" className="ev3-link" onClick={onLogin}>Kirish oynasiga</button></div>
    </Screen>
  );
}

export function ResetIdentityScreen({ who, setWho, clinicId, username, onClinic, onUser, onNext, onLogin, onHelp, error, onBack }) {
  return (
    <Screen title="Parolni tiklash" subtitle="1-qadam: hisobingizni aniqlaymiz" onBack={onBack}>
      <div className="ev3-big" style={{ width: 72, height: 72, background: '#e8f6f8', color: '#0e7a8b' }}><Lock size={32} /></div>
      <p className="ev3-sub" style={{ textAlign: 'left', fontWeight: 600, color: '#0c1222' }}>Siz kimsiz?</p>
      <div className="ev3-seg">
        <button type="button" className={who === 'owner' ? 'on' : ''} onClick={() => setWho('owner')}><span className="ev3-btnrow"><Building2 size={16} /> Klinika egasi</span></button>
        <button type="button" className={who === 'staff' ? 'on' : ''} onClick={() => setWho('staff')}><span className="ev3-btnrow"><Stethoscope size={16} /> Shifokor/xodim</span></button>
      </div>
      <Field label="Klinika ID" required error={error}>
        <TextInput value={clinicId} onChange={onClinic} placeholder="smile-dent" icon={<Building2 size={18} color="#5b6577" />} />
      </Field>
      <Field label="Foydalanuvchi nomi" required>
        <TextInput value={username} onChange={onUser} placeholder="Foydalanuvchi nomingiz" icon={<User size={18} color="#5b6577" />} />
      </Field>
      <Primary onClick={onNext}>Davom etish</Primary>
      <div className="ev3-note"><Info size={18} color="#0e7a8b" /><span>Shifokor yoki xodim bo'lsangiz, parolni klinika administratori tiklaydi.</span></div>
      <button type="button" className="ev3-link" onClick={onLogin}>Kirish oynasiga qaytish</button>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function ResetStaffScreen({ onLogin, onHelp, onBack, who = 'staff', onWho, clinicId, username }) {
  return (
    <Screen title="Parolni tiklash" subtitle="1-qadam: hisobingizni aniqlaymiz" onBack={onBack}>
      <p className="ev3-sub" style={{ textAlign: 'left', fontWeight: 600, color: '#0c1222' }}>Siz kimsiz?</p>
      <div className="ev3-seg">
        <button type="button" className={who === 'owner' ? 'on' : ''} onClick={() => onWho?.('owner')}><span className="ev3-btnrow"><Building2 size={16} /> Klinika egasi</span></button>
        <button type="button" className={who === 'staff' ? 'on' : ''} onClick={() => onWho?.('staff')}><span className="ev3-btnrow"><Stethoscope size={16} /> Shifokor/xodim</span></button>
      </div>
      <div className="ev3-big" style={{ width: 72, height: 72, background: '#e8f6f8', color: '#0e7a8b' }}><Users size={32} /></div>
      <h2 className="ev3-h2">Parolni klinika administratori tiklaydi</h2>
      <p className="ev3-sub">Klinikangiz administratoriga murojaat qiling. U sizga yangi vaqtinchalik parol beradi.</p>
      <div className="ev3-cardx" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span className="ev3-mini"><Building2 size={20} /></span>
        <span>
          <span className="ev3-sub" style={{ textAlign: 'left', display: 'block' }}>Klinika ID · {clinicId || '—'}</span>
          <b>{username || 'foydalanuvchi nomi'}</b>
        </span>
      </div>
      <div className="ev3-note"><Info size={18} color="#0e7a8b" /><span>Administratorga <b>Klinika ID</b> va <b>foydalanuvchi nomingizni</b> ayting.</span></div>
      <Primary onClick={onLogin}>Kirish oynasiga qaytish</Primary>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function ResetOwnerScreen({ clinicId, username, password, onPassword, onSave, onLogin, onHelp, onBack }) {
  const rules = passwordRules(password);
  return (
    <Screen title="Yangi parol" subtitle="2-qadam: yangi parol o'rnating" onBack={onBack}>
      <div className="ev3-big" style={{ width: 72, height: 72, background: '#e8f6f8', color: '#0e7a8b' }}><Lock size={32} /></div>
      <div className="ev3-cardx" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span className="ev3-mini"><Building2 size={20} /></span>
        <span>
          <span className="ev3-sub" style={{ textAlign: 'left', display: 'block' }}>Klinika egasi · {clinicId}</span>
          <b>{username}</b>
        </span>
      </div>
      <Field label="Yangi parol" required>
        <PasswordInput value={password} onChange={onPassword} placeholder="Yangi parol" />
      </Field>
      <div className="ev3-rules">
        <span className={rules.length ? 'yes' : ''}><i className={`ev3-dot${rules.length ? ' yes' : ''}`}>{rules.length ? <Check size={14} /> : null}</i> Kamida 8 ta belgi</span>
        <span className={rules.digit ? 'yes' : ''}><i className={`ev3-dot${rules.digit ? ' yes' : ''}`}>{rules.digit ? <Check size={14} /> : null}</i> Kamida 1 ta raqam</span>
      </div>
      <Primary disabled={!rules.length || !rules.digit} onClick={onSave}>Parolni saqlash</Primary>
      <button type="button" className="ev3-link" onClick={onLogin}>Kirish oynasiga qaytish</button>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function SupportScreen({ topic, message, onTopic, onMessage, onSend, onBack }) {
  const ready = topic && message.trim().length >= 10 && message.trim().length <= 1000;
  return (
    <Screen title="Yordam" subtitle="Savolingizni yozing, javob shu yerda keladi" onBack={onBack}>
      <Field label="Mavzu" required>
        <div className="ev3-input">
          <Headphones size={18} color="#5b6577" />
          <select aria-label="Mavzu" value={topic} onChange={(event) => onTopic(event.target.value)}>
            <option value="">Tanlang</option>
            <option>Kirish / ro'yxatdan o'tish</option>
            <option>Karta ulash va to'lov</option>
            <option>Tariflar</option>
            <option>Boshqa</option>
          </select>
        </div>
      </Field>
      <Field label="Xabar" required>
        <textarea aria-label="Xabar" value={message} onChange={(event) => onMessage(event.target.value)} placeholder="Savolingizni yoki muammoni yozing…" style={{ minHeight: 120, borderRadius: 12, border: '1px solid #e3e8ef', background: '#f3f5f8', padding: 12, font: '500 15px Inter, system-ui, sans-serif' }} />
      </Field>
      <Primary disabled={!ready} onClick={onSend}><span className="ev3-btnrow"><Send size={18} /> Yuborish</span></Primary>
      {!ready ? <p className="ev3-why">Mavzu va xabar (10–1000 belgi) kerak</p> : null}
      <p className="ev3-kicker">MENING MUROJAATLARIM</p>
      <div className="ev3-dashed">Hozircha murojaatlar yo'q</div>
      <div className="ev3-grow" />
      <div className="ev3-cardx">
        <p className="ev3-sub" style={{ textAlign: 'left' }}>ALOQA</p>
        <div className="ev3-kv"><span>Email</span><a href="mailto:hello@shifo.uz">hello@shifo.uz</a></div>
        <div className="ev3-kv"><span>Telegram</span><a href="https://t.me/shifocrm" target="_blank" rel="noreferrer">t.me/shifocrm</a></div>
      </div>
    </Screen>
  );
}
