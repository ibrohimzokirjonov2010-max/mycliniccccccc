import { Children, isValidElement, useLayoutEffect, useState } from 'react';
import { ArrowLeft, BarChart3, Building2, CalendarDays, Check, ClipboardList, Eye, EyeOff, Lock, Phone, Stethoscope, Users } from 'lucide-react';
import lockup from './brand/lockup-light.svg';
import mark from './brand/mark-light.svg';
import { useTranslation } from '@/i18n/LanguageContext';
import './ev3.css';
import './ev3-mockup.css';

function isFoot(child) {
  return isValidElement(child) && child.type?.ev3Foot === true;
}

function ChairArt() {
  return (
    <svg className="ev3-chair" viewBox="0 0 420 280" aria-hidden="true">
      <ellipse cx="210" cy="248" rx="150" ry="18" fill="rgba(255,255,255,0.14)" />
      <path d="M118 214c8-78 28-132 78-146 36-10 78 8 96 48 14 32 8 62-10 92" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.9)" strokeWidth="8" strokeLinejoin="round" />
      <path d="M168 92c28-18 70-16 96 8" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="8" strokeLinecap="round" />
      <rect x="96" y="206" width="168" height="18" rx="9" fill="rgba(255,255,255,0.92)" />
      <rect x="248" y="168" width="18" height="56" rx="8" fill="rgba(186,220,255,0.95)" />
      <circle cx="292" cy="78" r="28" fill="rgba(255,255,255,0.2)" stroke="rgba(255,255,255,0.7)" strokeWidth="6" />
      <path d="M292 64v28M278 78h28" stroke="rgba(255,255,255,0.85)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function Stage({ children }) {
  const { t } = useTranslation();
  useLayoutEffect(() => {
    const stage = document.querySelector('.ev3-stage');
    if (stage) stage.scrollTop = 0;
    window.scrollTo(0, 0);
  }, []);
  return (
    <div className="ev3-stage">
      <aside className="ev3-brand">
        <picture>
          <source srcSet="/brand/auth-panel.webp" type="image/webp" />
          <img
            className="ev3-brand-art"
            src="/brand/auth-panel.jpg"
            alt={t('remaining.signup.brandAlt')}
          />
        </picture>
        <h2 className="ev3-brand-lead">{t('remaining.signup.brandLead')}</h2>
        <div className="ev3-brand-rest" aria-hidden="true">
          <img className="ev3-brand-logo ev3-brand-logo-dark" src="/brand/lockup-on-dark.svg" alt="" />
          <p className="ev3-brand-copy">{t('remaining.signup.brandCopy')}</p>
          <ul className="ev3-brand-list">
            <li><CalendarDays size={18} /> {t('remaining.signup.brandAppt')}</li>
            <li><Users size={18} /> {t('remaining.signup.brandPatients')}</li>
            <li><ClipboardList size={18} /> {t('remaining.signup.brandPlans')}</li>
            <li><BarChart3 size={18} /> {t('remaining.signup.brandReports')}</li>
          </ul>
          <ChairArt />
        </div>
      </aside>
      <div className="ev3-pane">{children}</div>
    </div>
  );
}

export function Screen({ title, subtitle, onBack, showMark = false, layout, dock = false, children }) {
  const { t } = useTranslation();
  const items = Children.toArray(children);
  const foot = items.filter(isFoot);
  const body = items.filter((child) => !isFoot(child));
  return (
    <div className={`ev3-screen${layout ? ` is-${layout}` : ''}${dock ? ' has-dock' : ''}`}>
      <div className="ev3-mobile-logo"><Lockup /></div>
      <div className="ev3-card">
        <div className="ev3-top">
          {onBack ? (
            <button type="button" className="ev3-back" aria-label={t('remaining.signup.backAria')} onClick={onBack}>
              <ArrowLeft size={22} />
            </button>
          ) : null}
          <h1>{title}</h1>
          {showMark ? <img className="ev3-mark" src={mark} alt="" /> : null}
        </div>
        {subtitle ? <p className="ev3-sub">{subtitle}</p> : null}
        {body}
      </div>
      {foot}
    </div>
  );
}

export function Lockup() {
  return (
    <div className="ev3-logo">
      <img src={lockup} alt="EvroDent CRM" />
    </div>
  );
}

export function Field({ label, required, hint, error, ok, children, extra }) {
  return (
    <label className="ev3-field">
      <span className="ev3-label">
        {label}
        {required ? <i>*</i> : null}
        {extra}
      </span>
      {children}
      {error ? <p className="ev3-err" role="alert">{error}</p> : null}
      {ok ? <p className="ev3-ok">{ok}</p> : null}
      {hint && !error ? <p className="ev3-sub" style={{ textAlign: 'left' }}>{hint}</p> : null}
    </label>
  );
}

export function TextInput({ icon, type = 'text', value, onChange, placeholder, autoComplete, inputMode, name, bad, good, suffix }) {
  return (
    <div className={`ev3-input${bad ? ' bad' : ''}${good ? ' ok' : ''}`}>
      {icon}
      <input
        name={name}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        onChange={(event) => onChange(event.target.value)}
      />
      {suffix}
    </div>
  );
}

export function PasswordInput({ value, onChange, placeholder, name = 'password', bad }) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  return (
    <TextInput
      name={name}
      type={shown ? 'text' : 'password'}
      value={value}
      onChange={onChange}
      placeholder={placeholder || t('remaining.signup.passwordPhDefault')}
      autoComplete="current-password"
      bad={bad}
      icon={<Lock size={18} color="#5b6577" />}
      suffix={(
        <button type="button" className="ev3-eye" aria-label={shown ? t('remaining.signup.hidePassword') : t('remaining.signup.showPassword')} onClick={() => setShown((v) => !v)}>
          {shown ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      )}
    />
  );
}

export function PhoneInput({ value, onChange, bad }) {
  return (
    <div className={`ev3-input${bad ? ' bad' : ''}`}>
      <Phone size={18} color="#5b6577" />
      <span className="ev3-prefix">+998</span>
      <input
        name="phone"
        inputMode="numeric"
        autoComplete="tel"
        placeholder="90 123 45 67"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

export function Primary({ children, disabled, onClick, type = 'button' }) {
  return (
    <button type={type} className={`ev3-btn${disabled ? ' dis' : ''}`} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

export function Help() {
  const { t } = useTranslation();
  return (
    <a className="ev3-help" href="https://t.me/dentist_shaxin" target="_blank" rel="noreferrer">
      {t('remaining.signup.helpPrompt')} <b>{t('remaining.signup.helpCta')}</b>
    </a>
  );
}

export function AccountLine({ prompt, action, onClick }) {
  return (
    <button type="button" className="ev3-foot" onClick={onClick}>
      {prompt} <b>{action}</b>
    </button>
  );
}

export function Question({ label, onClick }) {
  return (
    <button type="button" className="ev3-qh" aria-label={label} onClick={onClick}>?</button>
  );
}

export function RoleCard({ title, text, selected, onClick, icon }) {
  return (
    <button type="button" className={`ev3-role${selected ? ' on' : ''}`} aria-pressed={selected} onClick={onClick}>
      <span className="ic">{icon}</span>
      <span style={{ flex: 1 }}>
        <h3>{title}</h3>
        <p>{text}</p>
      </span>
      <span className="ev3-radio">{selected ? <Check size={14} /> : null}</span>
    </button>
  );
}

export function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.17l7.73 6c4.51-4.18 7.09-10.36 7.09-17.64z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export { Building2, Stethoscope, Check };
