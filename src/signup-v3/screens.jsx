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
import { CITIES, PLANS, SPECIALTIES, formatPhone, money, passwordRules, planById, specialtyLabel } from './validate';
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
  const { t } = useTranslation();
  const rolesRef = useRef(null);
  useEffect(() => {
    if (!roleNudge) return undefined;
    const node = rolesRef.current;
    node?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    node?.querySelector?.('button')?.focus?.();
    return undefined;
  }, [roleNudge]);
  return (
    <Screen title={t('signup.register')} subtitle={t('signup.roleTitle')} onBack={onBack} layout="roles">
      <Steps current={1} />
      <p className="ev3-h2">{t('signup.roleAsk')}</p>
      <div ref={rolesRef} className={`ev3-roles${roleNudge ? ' nudge' : ''}`}>
        <RoleCard title={t('signup.owner')} text={t('signup.ownerHint')} selected={role === 'owner'} onClick={() => onRole('owner')} icon={<Building2 size={18} />} />
        <RoleCard title={t('signup.staff')} text={t('signup.staffHint')} selected={role === 'staff'} onClick={() => onRole('staff')} icon={<Stethoscope size={18} />} />
      </div>
      <div className="ev3-ban"><span className="ev3-ban-ic"><Clock size={18} /></span><div><b>{t('signup.trial')}</b><span>{t('signup.trialOwners')}</span></div></div>
      <Primary disabled={!role} onClick={onNext}><span className="ev3-btnrow">{t('signup.continue')} <ChevronRight size={18} /></span></Primary>
      {!role ? <p className="ev3-why">{t('signup.pickRole')}</p> : null}
      <div className="ev3-or">{t('signup.or')}</div>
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
  const { t } = useTranslation();
  return (
    <Screen title={t('signup.register')} subtitle={t('signup.ownerSubtitle')} onBack={onBack} layout="wide">
      <Steps current={2} />
      <div className="ev3-chips">
        <div className="ev3-chip">{t('signup.owner')} <button type="button" onClick={onRole}>{t('signup.change')}</button></div>
        <span className="ev3-trial"><Clock size={14} /> {t('signup.trialDays')}</span>
      </div>
      <form className="ev3-body ev3-ownerform" onSubmit={onSubmit}>
        {banner ? <p className="ev3-err" role="alert">{banner}</p> : null}
        <Field label={t('signup.clinicName')} required error={errors.clinicName}>
          <TextInput name="clinicName" value={form.clinicName} onChange={(v) => set({ clinicName: v })} placeholder={t('signup.clinicNamePh')} bad={!!errors.clinicName} icon={<Building2 size={18} color="#5b6577" />} />
        </Field>
        <Field label={t('signup.fullName')} required error={errors.name}>
          <TextInput name="name" value={form.name} onChange={(v) => set({ name: v })} placeholder={t('signup.fullNamePh')} bad={!!errors.name} icon={<User size={18} color="#5b6577" />} />
        </Field>
        <Field label={t('signup.phone')} required error={errors.phone}>
          <PhoneInput value={form.phone} onChange={(v) => set({ phone: formatPhone(v) })} bad={!!errors.phone} />
        </Field>
        <Field label={t('signup.city')} extra={<span style={{ color: '#5b6577', fontWeight: 500 }}>{t('signup.optional')}</span>} error={errors.city}>
          <div className="ev3-input">
            <MapPin size={18} color="#5b6577" />
            <select aria-label={t('signup.city')} value={form.city} onChange={(event) => set({ city: event.target.value })}>
              <option value="">{t('signup.choose')}</option>
              {CITIES.map((city) => <option key={city} value={city}>{city}</option>)}
            </select>
          </div>
        </Field>
        {googleMode ? null : (
          <div className="ev3-pair">
            <Field label={t('signup.username')} required error={errors.username}>
              <TextInput name="username" value={form.username} onChange={(v) => set({ username: v.toLowerCase() })} placeholder="dilshod.k" autoComplete="username" bad={!!errors.username} icon={<User size={18} color="#5b6577" />} />
            </Field>
            <Field label={t('signup.password')} required error={errors.password}>
              <PasswordInput name="new-password" value={form.password} onChange={(v) => set({ password: v })} placeholder={t('signup.passwordPh')} bad={!!errors.password} />
            </Field>
          </div>
        )}
        <button type="button" className="ev3-check" onClick={() => set({ consent: !form.consent })}>
          <span className={`ev3-box${form.consent ? ' on' : ''}`}>{form.consent ? <Check size={14} /> : null}</span>
          <span>{t('signup.consent')}</span>
        </button>
        {errors.consent ? <p className="ev3-err">{errors.consent}</p> : null}
        <Primary type="submit" disabled={busy}>{busy ? t('signup.checking') : t('signup.register')}</Primary>
        {googleMode ? null : (
          <>
            <div className="ev3-or">{t('signup.or')}</div>
            {google || <button type="button" className="ev3-google" onClick={onGoogle}><GoogleFace /></button>}
          </>
        )}
      </form>
      <Foot hasAccount onLogin={onLogin} onHelp={onHelp} />
    </Screen>
  );
}

export function DoctorScreen({ form, errors, lookup, set, onSubmit, onRole, onLogin, onHelp, onMissing, onBack }) {
  const { t } = useTranslation();
  return (
    <Screen title={t('signup.register')} subtitle={t('signup.staffSubtitle')} onBack={onBack} layout="wide" dock>
      <Steps current={2} />
      <div className="ev3-chip"><Stethoscope size={16} /> {t('signup.staff')} <button type="button" onClick={onRole}>{t('signup.change')}</button></div>
      <form className="ev3-body" onSubmit={onSubmit}>
        <Field
          label={t('signup.clinicId')}
          required
          error={errors.clinicId || (lookup === 'missing' ? t('signup.clinicMissing') : '')}
          ok={lookup === 'found' ? t('signup.clinicFound', { name: form.clinicName }) : ''}
          extra={(
            <>
              <Question label={t('signup.askAdmin')} onClick={() => set({ tip: !form.tip })} />
              <button type="button" className="ev3-link ev3-inline" onClick={onMissing}>{t('signup.noClinicId')}</button>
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
            {t('signup.askAdminSheet')}
            <button type="button" className="ev3-link" onClick={onRole}>{t('signup.openClinic')}</button>
          </div>
        ) : null}
        <Field label={t('signup.fullName')} required error={errors.name}>
          <TextInput value={form.name} onChange={(v) => set({ name: v })} placeholder={t('signup.fullNamePh')} bad={!!errors.name} icon={<User size={18} color="#5b6577" />} />
        </Field>
        <Field label={t('signup.phone')} required error={errors.phone}>
          <PhoneInput value={form.phone} onChange={(v) => set({ phone: formatPhone(v) })} bad={!!errors.phone} />
        </Field>
        <Field label={t('signup.specialty')} required error={errors.specialty}>
          <div className="ev3-input">
            <select aria-label={t('signup.specialty')} value={form.specialty} onChange={(event) => set({ specialty: event.target.value })}>
              <option value="">{t('signup.choose')}</option>
              {SPECIALTIES.map((item) => <option key={item} value={item}>{specialtyLabel(item)}</option>)}
            </select>
          </div>
        </Field>
        {form.specialty === 'boshqa' ? (
          <Field label={t('signup.specialtyOther')} required error={errors.specialtyOther}>
            <TextInput value={form.specialtyOther} onChange={(v) => set({ specialtyOther: v })} placeholder={t('signup.write')} />
          </Field>
        ) : null}
        <div className="ev3-pair">
          <Field label={t('signup.username')} required error={errors.username}>
            <TextInput value={form.username} onChange={(v) => set({ username: v.toLowerCase() })} placeholder="aziza.r" bad={!!errors.username} icon={<User size={18} color="#5b6577" />} />
          </Field>
          <Field label={t('signup.password')} required error={errors.password}>
            <PasswordInput value={form.password} onChange={(v) => set({ password: v })} placeholder={t('signup.passwordPh')} bad={!!errors.password} />
          </Field>
        </div>
        <div className="ev3-dock">
          {lookup !== 'found' ? <p className="ev3-why">{t('signup.waitClinic')}</p> : null}
          <Primary type="submit" disabled={lookup !== 'found'}>{t('signup.sendRequest')}</Primary>
        </div>
      </form>
      <Foot hasAccount onLogin={onLogin} onHelp={onHelp} />
    </Screen>
  );
}

export function TariffScreen({ plan, onPlan, onNext, onLater, onBack }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState({});
  return (
    <Screen title={t('signup.pickPlan')} subtitle={t('signup.pickPlanHint')} onBack={onBack} layout="plans" dock>
      <div className="ev3-ban"><Clock size={18} color="#b54708" /><div><b>{t('signup.trial')}</b><span>{t('signup.trialPayHint')}</span></div></div>
      <div className="ev3-plans">
      {PLANS.map((item) => {
        const bullets = gatedPlanBullets(item.id);
        const expanded = !!open[item.id];
        const windowed = planBulletWindow(bullets, expanded);
        const listId = `plan-features-${item.id}`;
        return (
          <div key={item.id} className={`ev3-plan${plan === item.id ? ' on' : ''}`}>
            <button type="button" className="ev3-plan-hit" aria-pressed={plan === item.id} onClick={() => onPlan(item.id)}>
              {item.popular ? <span className="ev3-pop">{t('signup.popular')}</span> : null}
              <span className="ph">
                <span className="ev3-radio" style={plan === item.id ? { border: '7px solid #1d64f2' } : undefined} />
                <span><h3>{item.name}</h3><p className="blurb">{item.blurb}</p></span>
                <span className="price"><b>{money(item.price)}</b><span>{t('signup.perMonth')}</span></span>
              </span>
            </button>
            <ul id={listId}>
              {item.id !== 'basic' ? <li className="ev3-plan-inherit">{item.id === 'pro' ? t('remaining.signup.inheritBasic') : t('remaining.signup.inheritPro')}</li> : null}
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
                {expanded ? t('signup.hide') : t('signup.showAll', { count: windowed.hiddenCount })}
                {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
            ) : null}
          </div>
        );
      })}
      </div>
      <div className="ev3-dock"><Primary onClick={onNext}><span className="ev3-btnrow">{t('signup.continuePlan', { name: planById(plan).name })} <ChevronRight size={18} /></span></Primary></div>
      <button type="button" className="ev3-link" style={{ alignSelf: 'center' }} onClick={onLater}>{t('signup.later')}</button>
    </Screen>
  );
}

function PaySoon({ name, note }) {
  const { t } = useTranslation();
  return (
    <button type="button" className="ev3-pay soon" disabled>
      <span className="ev3-pay-mark">{name}</span>
      <span><b>{name}</b><span className="sub">{note}</span></span>
      <em>{t('remaining.signup.comingSoon')}</em>
    </button>
  );
}

export function OrderScreen({ plan, until, consent, onConsent, onEdit, onNext, onBack, onHelp }) {
  const { t } = useTranslation();
  const chosen = planById(plan);
  return (
    <Screen title={t('remaining.signup.payTitle')} subtitle={t('remaining.signup.paySubtitle')} onBack={onBack} layout="pay" dock>
      <div className="ev3-cardx">
        <div className="ev3-kv"><b>{chosen.name}</b><button type="button" className="ev3-link" onClick={onEdit}>{t('signup.change')}</button></div>
        <p className="ev3-sub" style={{ textAlign: 'left' }}>{chosen.blurb}</p>
        <div className="ev3-kv"><span>{t('remaining.signup.nextPayment')}</span><b>{money(chosen.price)} {t('signup.perMonth')}</b></div>
        <div className="ev3-trialrow"><span>{t('remaining.signup.freeTrial')}</span><b>{t('remaining.signup.trialUntil', { until })}</b></div>
      </div>
      <p className="ev3-kicker">{t('remaining.signup.pickPayMethod')}</p>
      <div className="ev3-pay on">
        <span className="ev3-pay-mark">Click</span>
        <span><b>{t('remaining.signup.payWithClick')}</b><span className="sub">{t('remaining.signup.clickCards')}</span></span>
        <span className="ev3-radio" />
      </div>
      <PaySoon name="Payme" note={t('remaining.signup.paymeHint')} />
      <PaySoon name="Uzum" note={t('remaining.signup.uzumHint')} />
      <PaySoon name="Paynet" note={t('remaining.signup.paynetHint')} />
      <button type="button" className="ev3-check" onClick={() => onConsent(!consent)}>
        <span className={`ev3-box${consent ? ' on' : ''}`}>{consent ? <Check size={14} /> : null}</span>
        <span>{t('remaining.signup.consentAutoPay')}</span>
      </button>
      <div className="ev3-free">
        <b>{t('remaining.signup.noChargeToday')}</b>
        <span>{t('remaining.signup.firstPayOn', { until, amount: money(chosen.price) })}</span>
      </div>
      <p className="ev3-cancel">{t('remaining.signup.cancelBind')}</p>
      <div className="ev3-dock"><Primary disabled={!consent} onClick={onNext}><span className="ev3-btnrow">{t('remaining.signup.payNow')} <ChevronRight size={18} /></span></Primary></div>
      {!consent ? <p className="ev3-why">{t('remaining.signup.consentToContinue')}</p> : null}
      <p className="ev3-secure"><Shield size={16} /> {t('remaining.signup.securePay')}</p>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function CardScreen({ form, errors, set, onSubmit, onBack, onHelp, busy, plan = 'pro', until = '' }) {
  const { t } = useTranslation();
  const chosen = planById(plan);
  return (
    <Screen title={t('remaining.signup.connectCard')} subtitle={t('remaining.signup.connectCardHint')} onBack={onBack} layout="pay">
      <p className="ev3-kicker">{t('remaining.signup.planKicker')}</p>
      <div className="ev3-cardx">
        <div className="ev3-kv"><span>{t('remaining.signup.planLabel')}</span><b>{chosen.name}</b></div>
        <div className="ev3-kv"><span>{t('remaining.signup.freeTrial')}</span><b>{until ? t('remaining.signup.trialUntilShort', { until }) : t('remaining.signup.trialDaysOnly')}</b></div>
        <div className="ev3-kv"><span>{t('remaining.signup.nextPayment')}</span><b>{money(chosen.price)} {t('signup.perMonth')}</b></div>
      </div>
      <form className="ev3-body" onSubmit={onSubmit}>
        <Field label={t('remaining.signup.cardNumber')} required error={errors.card}>
          <TextInput inputMode="numeric" autoComplete="cc-number" value={form.card} onChange={(v) => set({ card: v })} placeholder="0000 0000 0000 0000" bad={!!errors.card} icon={<CreditCard size={18} color="#5b6577" />} />
        </Field>
        <Field label={t('remaining.signup.expiry')} required error={errors.expiry}>
          <TextInput inputMode="numeric" autoComplete="cc-exp" value={form.expiry} onChange={(v) => set({ expiry: v })} placeholder="OO/YY" bad={!!errors.expiry} />
        </Field>
        <p className="ev3-sub" style={{ textAlign: 'left' }}>{t('remaining.signup.uzcardHint')}</p>
        <div className="ev3-free">
          <b>{t('remaining.signup.noChargeToday')}</b>
          <span>{t('remaining.signup.trialNoCharge', { until: until || t('remaining.signup.in14Days'), amount: money(chosen.price) })}</span>
        </div>
        <p className="ev3-cancel">{t('remaining.signup.cancelBind')}</p>
        <Primary type="submit" disabled={busy}><span className="ev3-btn-wrap">{t('remaining.signup.connectAndStart')}</span></Primary>
        <p className="ev3-secure"><Shield size={16} /> {t('remaining.signup.securePay')}</p>
      </form>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function SmsScreen({ digits, phoneMask, seconds, error, onDigit, onResend, onSubmit, onBack, onHelp }) {
  const { t } = useTranslation();
  return (
    <Screen title={t('remaining.signup.enterSms')} onBack={onBack}>
      <div className="ev3-big" style={{ width: 72, height: 72, background: '#e8f6f8', color: '#0e7a8b' }}><Send size={34} /></div>
      <h2 className="ev3-h2">{t('remaining.signup.confirmCode')}</h2>
      <p className="ev3-sub">{t('remaining.signup.clickSentCode', { phone: phoneMask || '+998 •• ••• •• 67' })}</p>
      <div className="ev3-otp">
        {digits.map((digit, index) => (
          <input
            key={index}
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            maxLength={1}
            value={digit}
            aria-label={t('remaining.signup.codeDigit', { n: index + 1 })}
            onChange={(event) => onDigit(index, event.target.value)}
          />
        ))}
      </div>
      {error ? <p className="ev3-err">{error}</p> : null}
      <div className="ev3-center">
        <button type="button" className="ev3-link" disabled={seconds > 0} onClick={onResend}>
          <Send size={16} />
          {seconds > 0 ? t('remaining.signup.resendIn', { seconds: String(seconds).padStart(2, '0') }) : t('remaining.signup.resend')}
        </button>
      </div>
      <Primary disabled={digits.join('').length < 6} onClick={onSubmit}>{t('common.confirm')}</Primary>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function TrialScreen({ plan, until, amount, mask, onNext }) {
  const { t } = useTranslation();
  const chosen = planById(plan);
  return (
    <Screen title={t('remaining.signup.trialStartedTitle')}>
      <div className="ev3-big" style={{ background: '#e8f6f8', color: '#067647' }}><Check size={42} /></div>
      <h2 className="ev3-h2">{t('remaining.signup.trialStarted')}</h2>
      <p className="ev3-sub">{t('remaining.signup.planActivated')}</p>
      <div className="ev3-cardx">
        <div className="ev3-kv"><span>{t('remaining.signup.planLabel')}</span><b>{chosen.name}</b></div>
        <div className="ev3-kv"><span>{t('remaining.signup.firstChargeDate')}</span><b>{until}</b></div>
        <div className="ev3-kv"><span>{t('remaining.signup.amount')}</span><b>{money(amount)} {t('signup.perMonth')}</b></div>
        <div className="ev3-kv"><span>{t('remaining.signup.linkedCard')}</span><b>Click · {mask || '•••• 0000'}</b></div>
      </div>
      <Primary onClick={onNext}>{t('signup.continue')}</Primary>
    </Screen>
  );
}

export function CardErrorScreen({ plan, onRetry, onHelp, onLater }) {
  const { t } = useTranslation();
  return (
    <Screen title={t('remaining.signup.cardConnectTitle')}>
      <div className="ev3-big" style={{ background: '#feeceb', color: '#d92d20' }}><X size={42} /></div>
      <h2 className="ev3-h2">{t('remaining.signup.cardFailed')}</h2>
      <p className="ev3-sub">{t('remaining.signup.cardFailedHint')}</p>
      <div className="ev3-cardx">
        <div className="ev3-kv"><span>{t('remaining.signup.planLabel')}</span><b>{planById(plan).name}</b></div>
        <div className="ev3-kv"><span>{t('remaining.signup.freeTrial')}</span><b>{t('remaining.signup.trialAfterCard')}</b></div>
      </div>
      <Primary onClick={onRetry}><span className="ev3-btnrow"><RefreshCw size={18} /> {t('remaining.signup.retry')}</span></Primary>
      <button type="button" className="ev3-outline" onClick={onHelp}><span className="ev3-btnrow">{t('remaining.signup.help')}</span></button>
      <div className="ev3-center"><button type="button" className="ev3-link" onClick={onLater}>{t('remaining.signup.choosePlanLater')}</button></div>
    </Screen>
  );
}

export function CreatedScreen({ clinicId, onCopy, onShare, onDash, onInvite }) {
  const { t } = useTranslation();
  return (
    <Screen title={t('remaining.signup.clinicCreated')}>
      <div className="ev3-big" style={{ width: 72, height: 72, background: '#e8f6f8', color: '#0e7a8b' }}><Check size={36} /></div>
      <h2 className="ev3-h2">{t('remaining.signup.clinicCreatedYours')}</h2>
      <p className="ev3-sub">{t('remaining.signup.sendIdToDoctors')}</p>
      <div className="ev3-id">
        <span>{t('signup.clinicId')}</span>
        <strong>{clinicId || '—'}</strong>
        <div className="ev3-actions">
          <button type="button" onClick={onCopy}><span className="ev3-btnrow"><Copy size={16} /> {t('remaining.signup.copy')}</span></button>
          <button type="button" onClick={onShare}><span className="ev3-btnrow"><Share2 size={16} /> {t('remaining.signup.share')}</span></button>
        </div>
      </div>
      <div className="ev3-center">
        <button type="button" className="ev3-link" onClick={onInvite}><span className="ev3-btnrow"><UserPlus size={16} /> {t('remaining.signup.inviteDoctors')}</span></button>
      </div>
      <div className="ev3-steps">
        <div><em>1</em>{t('remaining.signup.addDoctor')}<ChevronRight size={18} /></div>
        <div><em>2</em>{t('remaining.signup.bookFirstVisit')}<ChevronRight size={18} /></div>
        <div><em>3</em>{t('remaining.signup.setupCashier')}<ChevronRight size={18} /></div>
      </div>
      <Primary onClick={onDash}>{t('remaining.signup.goDashboard')}</Primary>
    </Screen>
  );
}

export function PendingScreen({ clinicId, clinicName, onCheck, onChange, onLogin }) {
  const { t } = useTranslation();
  return (
    <Screen title={t('remaining.signup.requestSent')}>
      <div className="ev3-big" style={{ width: 72, height: 72, background: '#fff4e0', color: '#b54708' }}><Clock size={36} /></div>
      <h2 className="ev3-h2">{t('remaining.signup.requestSent')}</h2>
      <p className="ev3-sub">{t('remaining.signup.adminWillReview')}</p>
      <div className="ev3-cardx" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span className="ev3-mini"><Building2 size={20} /></span>
        <span><span className="ev3-sub" style={{ textAlign: 'left', display: 'block' }}>{t('remaining.signup.clinicDot', { id: clinicId })}</span><b>{clinicName}</b></span>
      </div>
      <p className="ev3-sub" style={{ textAlign: 'left' }}>{t('remaining.signup.whatHappensNext')}</p>
      <div className="ev3-steps">
        <div><em>1</em>{t('remaining.signup.adminApproves')}</div>
        <div><em>2</em>{t('remaining.signup.accountActivates')}</div>
        <div><em>3</em>{t('remaining.signup.loginWithId')}</div>
      </div>
      <Primary onClick={onCheck}><span className="ev3-btnrow"><RefreshCw size={18} /> {t('remaining.signup.checkStatus')}</span></Primary>
      <button type="button" className="ev3-outline" onClick={onChange}>{t('remaining.signup.changeClinicId')}</button>
      <div className="ev3-center"><button type="button" className="ev3-link" onClick={onLogin}>{t('remaining.signup.toLogin')}</button></div>
    </Screen>
  );
}

export function ResetIdentityScreen({ who, setWho, clinicId, username, onClinic, onUser, onNext, onLogin, onHelp, error, onBack }) {
  const { t } = useTranslation();
  return (
    <Screen title={t('remaining.signup.resetTitle')} subtitle={t('remaining.signup.resetStep1')} onBack={onBack}>
      <div className="ev3-big" style={{ width: 72, height: 72, background: '#e8f6f8', color: '#0e7a8b' }}><Lock size={32} /></div>
      <p className="ev3-sub" style={{ textAlign: 'left', fontWeight: 600, color: '#0c1222' }}>{t('remaining.signup.whoAreYou')}</p>
      <div className="ev3-seg">
        <button type="button" className={who === 'owner' ? 'on' : ''} onClick={() => setWho('owner')}><span className="ev3-btnrow"><Building2 size={16} /> {t('signup.owner')}</span></button>
        <button type="button" className={who === 'staff' ? 'on' : ''} onClick={() => setWho('staff')}><span className="ev3-btnrow"><Stethoscope size={16} /> {t('remaining.signup.staffShort')}</span></button>
      </div>
      <Field label={t('signup.clinicId')} required error={error}>
        <TextInput value={clinicId} onChange={onClinic} placeholder="smile-dent" icon={<Building2 size={18} color="#5b6577" />} />
      </Field>
      <Field label={t('signup.username')} required>
        <TextInput value={username} onChange={onUser} placeholder={t('signup.usernamePlaceholder')} icon={<User size={18} color="#5b6577" />} />
      </Field>
      <Primary onClick={onNext}>{t('signup.continue')}</Primary>
      <div className="ev3-note"><Info size={18} color="#0e7a8b" /><span>{t('remaining.signup.staffResetNote')}</span></div>
      <button type="button" className="ev3-link" onClick={onLogin}>{t('remaining.signup.backToLogin')}</button>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function ResetStaffScreen({ onLogin, onHelp, onBack, who = 'staff', onWho, clinicId, username }) {
  const { t } = useTranslation();
  return (
    <Screen title={t('remaining.signup.resetTitle')} subtitle={t('remaining.signup.resetStep1')} onBack={onBack}>
      <p className="ev3-sub" style={{ textAlign: 'left', fontWeight: 600, color: '#0c1222' }}>{t('remaining.signup.whoAreYou')}</p>
      <div className="ev3-seg">
        <button type="button" className={who === 'owner' ? 'on' : ''} onClick={() => onWho?.('owner')}><span className="ev3-btnrow"><Building2 size={16} /> {t('signup.owner')}</span></button>
        <button type="button" className={who === 'staff' ? 'on' : ''} onClick={() => onWho?.('staff')}><span className="ev3-btnrow"><Stethoscope size={16} /> {t('remaining.signup.staffShort')}</span></button>
      </div>
      <div className="ev3-big" style={{ width: 72, height: 72, background: '#e8f6f8', color: '#0e7a8b' }}><Users size={32} /></div>
      <h2 className="ev3-h2">{t('remaining.signup.staffResetTitle')}</h2>
      <p className="ev3-sub">{t('remaining.signup.staffResetBody')}</p>
      <div className="ev3-cardx" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span className="ev3-mini"><Building2 size={20} /></span>
        <span>
          <span className="ev3-sub" style={{ textAlign: 'left', display: 'block' }}>{t('remaining.signup.clinicIdDot', { id: clinicId || '—' })}</span>
          <b>{username || t('remaining.signup.usernameFallback')}</b>
        </span>
      </div>
      <div className="ev3-note"><Info size={18} color="#0e7a8b" /><span>{t('remaining.signup.tellAdmin')}</span></div>
      <Primary onClick={onLogin}>{t('remaining.signup.backToLogin')}</Primary>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function ResetOwnerScreen({ clinicId, username, password, onPassword, onSave, onLogin, onHelp, onBack }) {
  const { t } = useTranslation();
  const rules = passwordRules(password);
  return (
    <Screen title={t('remaining.signup.newPassword')} subtitle={t('remaining.signup.resetStep2')} onBack={onBack}>
      <div className="ev3-big" style={{ width: 72, height: 72, background: '#e8f6f8', color: '#0e7a8b' }}><Lock size={32} /></div>
      <div className="ev3-cardx" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span className="ev3-mini"><Building2 size={20} /></span>
        <span>
          <span className="ev3-sub" style={{ textAlign: 'left', display: 'block' }}>{t('remaining.signup.ownerDot', { id: clinicId })}</span>
          <b>{username}</b>
        </span>
      </div>
      <Field label={t('remaining.signup.newPassword')} required>
        <PasswordInput value={password} onChange={onPassword} placeholder={t('remaining.signup.newPassword')} />
      </Field>
      <div className="ev3-rules">
        <span className={rules.length ? 'yes' : ''}><i className={`ev3-dot${rules.length ? ' yes' : ''}`}>{rules.length ? <Check size={14} /> : null}</i> {t('remaining.signup.min8')}</span>
        <span className={rules.digit ? 'yes' : ''}><i className={`ev3-dot${rules.digit ? ' yes' : ''}`}>{rules.digit ? <Check size={14} /> : null}</i> {t('remaining.signup.minDigit')}</span>
      </div>
      <Primary disabled={!rules.length || !rules.digit} onClick={onSave}>{t('remaining.signup.savePassword')}</Primary>
      <button type="button" className="ev3-link" onClick={onLogin}>{t('remaining.signup.backToLogin')}</button>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function SupportScreen({ topic, message, onTopic, onMessage, onSend, onBack }) {
  const { t } = useTranslation();
  const ready = topic && message.trim().length >= 10 && message.trim().length <= 1000;
  return (
    <Screen title={t('remaining.signup.helpTitle')} subtitle={t('remaining.signup.helpSubtitle')} onBack={onBack}>
      <Field label={t('remaining.signup.topic')} required>
        <div className="ev3-input">
          <Headphones size={18} color="#5b6577" />
          <select aria-label={t('remaining.signup.topic')} value={topic} onChange={(event) => onTopic(event.target.value)}>
            <option value="">{t('signup.choose')}</option>
            <option value="login">{t('remaining.signup.topicLogin')}</option>
            <option value="card">{t('remaining.signup.topicCard')}</option>
            <option value="plans">{t('remaining.signup.topicPlans')}</option>
            <option value="other">{t('remaining.signup.topicOther')}</option>
          </select>
        </div>
      </Field>
      <Field label={t('remaining.signup.message')} required>
        <textarea aria-label={t('remaining.signup.message')} value={message} onChange={(event) => onMessage(event.target.value)} placeholder={t('remaining.signup.messagePh')} style={{ minHeight: 120, borderRadius: 12, border: '1px solid #e3e8ef', background: '#f3f5f8', padding: 12, font: '500 15px Inter, system-ui, sans-serif' }} />
      </Field>
      <Primary disabled={!ready} onClick={onSend}><span className="ev3-btnrow"><Send size={18} /> {t('remaining.signup.send')}</span></Primary>
      {!ready ? <p className="ev3-why">{t('remaining.signup.needTopicMessage')}</p> : null}
      <p className="ev3-kicker">{t('remaining.signup.myRequests')}</p>
      <div className="ev3-dashed">{t('remaining.signup.noRequests')}</div>
      <div className="ev3-grow" />
      <div className="ev3-cardx">
        <p className="ev3-sub" style={{ textAlign: 'left' }}>{t('remaining.signup.contact')}</p>
        <div className="ev3-kv"><span>Email</span><a href="mailto:hello@shifo.uz">hello@shifo.uz</a></div>
        <div className="ev3-kv"><span>Telegram</span><a href="https://t.me/shifocrm" target="_blank" rel="noreferrer">t.me/shifocrm</a></div>
      </div>
    </Screen>
  );
}
