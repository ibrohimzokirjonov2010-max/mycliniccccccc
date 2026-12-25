import { useEffect, useState } from 'react';
import { Copy, Eye, EyeOff, KeyRound } from 'lucide-react';
import { crmAuthApi } from '@/api/supabaseClient';
import { useTranslation } from '@/i18n/LanguageContext';
import { copyTextSafe } from '@/lib/copyText';
import { clinicStaffLoginUrl } from '@/lib/clinicLoginUrl';
import { toast } from 'sonner';

function fallbackClinicId() {
  try {
    return localStorage.getItem('current_clinic_id') || localStorage.getItem('clinic_id') || '';
  } catch {
    return '';
  }
}

async function copyValue(value, label, copiedText, failedText) {
  const copied = await copyTextSafe(value);
  if (copied) toast.success(copiedText.replace('{label}', label));
  else toast.error(failedText);
}

function CredLine({ label, value, copyLabel, copiedText, failedText, secret, revealed, onToggle, onCopy, showLabel, hideLabel, testid }) {
  const display = secret && !revealed ? '••••••••' : (value || '—');
  return (
    <div className="min-w-0" data-testid={testid}>
      <div className="mb-0.5 flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{label}</span>
        <div className="flex items-center gap-1">
          {secret ? (
            <button
              type="button"
              onClick={onToggle}
              aria-label={revealed ? hideLabel : showLabel}
              data-testid="own-credentials-eye"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600"
            >
              {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => (onCopy ? onCopy() : copyValue(value, label, copiedText, failedText))}
            disabled={!secret && !value}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-600 disabled:opacity-40"
          >
            <Copy className="h-3.5 w-3.5" />
            {copyLabel}
          </button>
        </div>
      </div>
      <div className="break-all rounded-lg border border-slate-100 bg-white px-2.5 py-1.5 font-mono text-[12px] font-bold leading-snug text-slate-800">
        {display}
      </div>
    </div>
  );
}

export default function OwnCredentialsCard({ username }) {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [password, setPassword] = useState('');
  const copyLabel = t('settings.credentials.copy', 'Nusxa');
  const copiedText = t('settings.credentials.copied', '{label} nusxalandi');
  const failedText = t('settings.credentials.copyFailed', "Nusxalab bo'lmadi");
  const passwordLabel = t('settings.credentials.password', 'Parol');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await crmAuthApi('own-credentials', { auth: true, body: {} });
      if (cancelled) return;
      if (result.status === 200 && result.data?.ok) setData(result.data);
      else {
        setData({
          login_url: clinicStaffLoginUrl(),
          clinic_id: fallbackClinicId(),
          username: username || '',
          hasRecoverablePassword: false,
          recoverable: false,
        });
      }
    })();
    return () => { cancelled = true; };
  }, [username]);

  const loginUrl = data?.login_url || clinicStaffLoginUrl();
  const clinicId = data?.clinic_id || fallbackClinicId();
  const login = data?.username || username || '';
  const recoverable = !!(data?.hasRecoverablePassword || data?.recoverable);

  const revealPassword = async () => {
    if (password) return password;
    const result = await crmAuthApi('reveal-credential', { auth: true, body: {} });
    const next = result.status === 200 && result.data?.password ? String(result.data.password) : '';
    if (next) setPassword(next);
    return next;
  };

  const togglePassword = async () => {
    if (revealed) {
      setRevealed(false);
      setPassword('');
      return;
    }
    const next = await revealPassword();
    if (next) setRevealed(true);
    else toast.error(t('settings.credentials.passwordHidden', "Parol ko'rsatilmaydi — yangilang"));
  };

  const copyPassword = async () => {
    const next = await revealPassword();
    if (!next) {
      toast.error(failedText);
      return;
    }
    await copyValue(next, passwordLabel, copiedText, failedText);
  };

  return (
    <div
      data-testid="own-credentials-card"
      className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2.5"
    >
      <div className="flex items-center gap-2">
        <KeyRound className="h-4 w-4 text-indigo-600" />
        <h4 className="text-[13px] font-bold text-slate-900">{t('settings.credentials.ownTitle', "Kirish ma'lumotlari")}</h4>
      </div>
      <p className="text-[12px] font-semibold leading-snug text-slate-600">
        {t('settings.credentials.ownHint', "Shu havola, Klinika ID, login va parol bilan kirasiz.")}
      </p>
      <CredLine
        label={t('settings.credentials.loginUrl', 'CRM kirish havolasi')}
        value={loginUrl}
        copyLabel={copyLabel}
        copiedText={copiedText}
        failedText={failedText}
        testid="own-credentials-url"
      />
      <CredLine
        label={t('settings.credentials.clinicId', 'Klinika ID')}
        value={clinicId}
        copyLabel={copyLabel}
        copiedText={copiedText}
        failedText={failedText}
        testid="own-credentials-clinic"
      />
      <CredLine
        label={t('settings.credentials.login', 'Login')}
        value={login}
        copyLabel={copyLabel}
        copiedText={copiedText}
        failedText={failedText}
        testid="own-credentials-login"
      />
      {recoverable ? (
        <CredLine
          label={passwordLabel}
          value={password}
          copyLabel={copyLabel}
          copiedText={copiedText}
          failedText={failedText}
          secret
          revealed={revealed}
          onToggle={togglePassword}
          onCopy={copyPassword}
          showLabel={t('settings.credentials.showPassword', "Parolni ko'rsatish")}
          hideLabel={t('settings.credentials.hidePassword', 'Parolni yashirish')}
          testid="own-credentials-password"
        />
      ) : (
        <p className="rounded-lg border border-amber-100 bg-amber-50 px-2.5 py-2 text-[12px] font-semibold text-amber-800" data-testid="own-credentials-password-hidden">
          {t('settings.credentials.passwordHidden', "Parol ko'rsatilmaydi — yangilang")}
        </p>
      )}
    </div>
  );
}
