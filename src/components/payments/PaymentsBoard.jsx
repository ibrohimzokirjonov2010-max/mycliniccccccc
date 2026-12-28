import {
  CalendarDays, Check, ChevronRight, Clock, Download, Info,
  Search, TrendingUp, Wallet, X,
} from 'lucide-react';
import { formatCurrency } from '@/lib/utils';
import { formatMoneyDigits, currencySuffix } from '@/lib/currencyLabel';
import { patientInitials } from '@/lib/paymentsBoardStats';
import '@/components/payments/paymentsPage.css';

function HeroArt() {
  return (
    <svg className="payments-hero-art" viewBox="0 0 128 88" fill="none" aria-hidden="true">
      <rect x="58" y="18" width="58" height="46" rx="10" fill="#1499AD" />
      <rect x="64" y="24" width="46" height="16" rx="4" fill="#EAF7F9" />
      <rect x="64" y="44" width="10" height="8" rx="2" fill="#7ED0D8" />
      <rect x="77" y="44" width="10" height="8" rx="2" fill="#7ED0D8" />
      <rect x="90" y="44" width="10" height="8" rx="2" fill="#7ED0D8" />
      <rect x="103" y="44" width="7" height="8" rx="2" fill="#F0FAFB" />
      <path d="M78 18V12.5C78 10.6 79.6 9 81.5 9H92.5C94.4 9 96 10.6 96 12.5V18" stroke="#0E7A8A" strokeWidth="3" />
      <rect x="86" y="4" width="28" height="34" rx="3" fill="#F8FCFD" stroke="#D5EEF1" />
      <path d="M92 14H108" stroke="#1499AD" strokeWidth="2" strokeLinecap="round" />
      <path d="M92 20H104" stroke="#9AD4DC" strokeWidth="2" strokeLinecap="round" />
      <path d="M92 26H106" stroke="#9AD4DC" strokeWidth="2" strokeLinecap="round" />
      <circle cx="108" cy="62" r="14" fill="#10B981" />
      <path d="M102.5 62.2L106.2 66L114 57.8" stroke="white" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PaymentsHero({ title, subtitle }) {
  return (
    <section className="payments-hero">
      <div className="payments-hero-glow" />
      <div className="payments-hero-icon">
        <Wallet className="w-6 h-6" />
      </div>
      <div className="payments-hero-copy">
        <h1 className="payments-hero-title">{title}</h1>
        <p className="payments-hero-sub">{subtitle}</p>
      </div>
      <HeroArt />
    </section>
  );
}

function KpiCard({ tone, icon: Icon, value, label, loading }) {
  return (
    <article className="payments-kpi">
      <div className="payments-kpi-top">
        <span className={`payments-kpi-badge is-${tone}`}>
          <Icon className="w-3.5 h-3.5" />
        </span>
        <TrendingUp className={`payments-kpi-trend is-${tone}`} />
      </div>
      <p className="payments-kpi-value">
        {loading ? '…' : (
          <>
            <span>{formatMoneyDigits(value || 0) || '0'}</span>
            <small>{currencySuffix()}</small>
          </>
        )}
      </p>
      <p className="payments-kpi-label">{label}</p>
    </article>
  );
}

export function PaymentsKpiRow({ total, paid, debt, labels, loading }) {
  return (
    <div className="payments-kpi-row">
      <KpiCard tone="total" icon={Wallet} value={total} label={labels.total} loading={loading} />
      <KpiCard tone="paid" icon={Check} value={paid} label={labels.paid} loading={loading} />
      <KpiCard tone="debt" icon={Clock} value={debt} label={labels.debt} loading={loading} />
    </div>
  );
}

export function PaymentsSearchRow({
  value,
  onChange,
  placeholder,
  extra,
  action,
}) {
  return (
    <div className="payments-search-row">
      <div className="payments-search">
        <Search className="payments-search-icon" />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
        {value ? (
          <button type="button" className="payments-search-clear" onClick={() => onChange('')} aria-label={placeholder}>
            <X className="w-4 h-4" />
          </button>
        ) : null}
      </div>
      {extra}
      {action}
    </div>
  );
}

export function PaymentsExportButton({ onClick, label }) {
  return (
    <button type="button" className="payments-icon-btn" onClick={onClick} title={label} aria-label={label}>
      <Download className="w-4 h-4" />
    </button>
  );
}

export function PaymentsFilterPills({ items, activeId, onChange }) {
  return (
    <div className="payments-pills">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`payments-pill${activeId === item.id ? ' is-active' : ''}`}
          onClick={() => onChange(item.id)}
        >
          {item.icon === 'calendar' ? <CalendarDays className="w-3.5 h-3.5" /> : null}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}

export function PaymentListCard({
  name,
  service,
  when,
  amount,
  debt,
  paidLabel,
  debtorLabel,
  onOpen,
  actions,
}) {
  const isDebt = Number(debt) > 0;
  const initials = patientInitials(name);
  return (
    <article
      className="payments-card"
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen?.();
        }
      }}
      role="button"
      tabIndex={0}
    >
      <div className="payments-card-avatar">{initials || '—'}</div>
      <div className="payments-card-main">
        <p className="payments-card-name">{name || '—'}</p>
        {service ? <p className="payments-card-service">{service}</p> : null}
        {when ? (
          <p className="payments-card-when">
            <CalendarDays className="w-3.5 h-3.5" />
            {when}
          </p>
        ) : null}
      </div>
      <div className="payments-card-side">
        <div className="payments-card-amount-wrap">
          <p className={`payments-card-amount ${isDebt ? 'is-debt' : 'is-paid'}`}>
            {formatCurrency(amount || 0)}
          </p>
          <span className={`payments-status ${isDebt ? 'is-debt' : 'is-paid'}`}>
            {isDebt ? <Clock className="w-3 h-3" /> : <Check className="w-3 h-3" />}
            {isDebt ? debtorLabel : paidLabel}
          </span>
        </div>
        {actions ? <div className="payments-card-actions" onClick={(e) => e.stopPropagation()}>{actions}</div> : null}
        <ChevronRight className="payments-card-chevron" />
      </div>
    </article>
  );
}

export function PaymentsFooter({ countLabel, lastLabel, total }) {
  return (
    <footer className="payments-footer">
      <div className="payments-footer-left">
        <span className="payments-footer-icon">
          <Info className="w-3.5 h-3.5" />
        </span>
        <div className="min-w-0">
          <p className="payments-footer-count">{countLabel}</p>
          {lastLabel ? <p className="payments-footer-last">{lastLabel}</p> : null}
        </div>
      </div>
      <p className="payments-footer-total">{formatCurrency(total || 0)}</p>
    </footer>
  );
}

export function PaymentsEmpty({ title, hint }) {
  return (
    <div className="payments-empty">
      <div className="payments-hero-icon" style={{ margin: '0 auto 12px' }}>
        <Wallet className="w-6 h-6" />
      </div>
      <p className="font-bold text-slate-600">{title}</p>
      {hint ? <p className="text-sm text-slate-400 mt-1">{hint}</p> : null}
    </div>
  );
}
