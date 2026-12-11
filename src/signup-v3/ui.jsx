import { useState } from 'react';
import { ArrowLeft, Building2, Check, Eye, EyeOff, HelpCircle, Lock, Stethoscope } from 'lucide-react';
import lockup from './brand/lockup-light.svg';
import mark from './brand/mark-light.svg';
import './ev3.css';

export function Stage({ children }) {
  return (
    <div className="ev3-stage">
      <div className="ev3-card">{children}</div>
    </div>
  );
}

export function Screen({ title, subtitle, onBack, showMark = false, children }) {
  return (
    <div className="ev3-screen">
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
      {children}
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
    <button type="button" className="ev3-q" aria-label={label} onClick={onClick}>
      <HelpCircle size={18} />
    </button>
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
      <span className="ev3-radio" />
    </button>
  );
}

export { Building2, Stethoscope, Check };
