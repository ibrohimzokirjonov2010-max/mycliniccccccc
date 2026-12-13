import { Children, isValidElement, useLayoutEffect, useState } from 'react';
import { ArrowLeft, Building2, Check, Eye, EyeOff, Lock, Phone, Stethoscope } from 'lucide-react';
import lockup from './brand/lockup-light.svg';
import mark from './brand/mark-light.svg';
import './ev3.css';

function isFoot(child) {
  return isValidElement(child) && child.type?.ev3Foot === true;
}

export function Stage({ children }) {
  useLayoutEffect(() => {
    const stage = document.querySelector('.ev3-stage');
    if (stage) stage.scrollTop = 0;
    window.scrollTo(0, 0);
  }, []);
  return (
    <div className="ev3-stage">
      <aside className="ev3-brand">
        <img className="ev3-brand-logo ev3-brand-logo-light" src={lockup} alt="EvroDent CRM" />
        <img className="ev3-brand-logo ev3-brand-logo-dark" src="/brand/lockup-on-dark.svg" alt="" />
        <p className="ev3-brand-lead">Bemorlar, qabullar va to'lovlar bir joyda.</p>
        <ul className="ev3-brand-list">
          <li><Check size={16} /> Bemor kartasi, tish xaritasi va davolash rejasi</li>
          <li><Check size={16} /> Qabul, to'lov va qarz bir joyda</li>
          <li><Check size={16} /> 14 kunlik bepul sinov</li>
        </ul>
      </aside>
      <div className="ev3-pane">{children}</div>
    </div>
  );
}

export function Screen({ title, subtitle, onBack, showMark = false, children }) {
  const items = Children.toArray(children);
  const foot = items.filter(isFoot);
  const body = items.filter((child) => !isFoot(child));
  return (
    <div className="ev3-screen">
      <div className="ev3-card">
        <div className="ev3-top">
          {onBack ? (
            <button type="button" className="ev3-back" aria-label="Ortga" onClick={onBack}>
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

export function PasswordInput({ value, onChange, placeholder = 'Parolingiz', name = 'password', bad }) {
  const [shown, setShown] = useState(false);
  return (
    <TextInput
      name={name}
      type={shown ? 'text' : 'password'}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      autoComplete="current-password"
      bad={bad}
      icon={<Lock size={18} color="#5b6577" />}
      suffix={(
        <button type="button" className="ev3-eye" aria-label={shown ? 'Parolni yashirish' : 'Parolni ko‘rsatish'} onClick={() => setShown((v) => !v)}>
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

export function Help({ onClick }) {
  return (
    <button type="button" className="ev3-help" onClick={onClick}>
      Savol bormi? <b>Yordam</b>
    </button>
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
