import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Copy, Eye, EyeOff } from 'lucide-react';
import { crmAuthApi } from '@/api/supabaseClient';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { useTranslation } from '@/i18n/LanguageContext';
import { copyTextSafe } from '@/lib/copyText';
import { clinicStaffLoginUrl } from '@/lib/clinicLoginUrl';
import { isStepUpRequired } from '@/lib/credentialStepUpClient';
import { canShowStaffTablePasswords } from '@/lib/credentialAccess';
import { toast } from 'sonner';
import { PasswordInput } from '@/components/ui/password-input';
import { Button } from '@/components/ui/button';

const StaffTableCredentialContext = createContext(null);

function fallbackClinicId() {
  try {
    return localStorage.getItem('current_clinic_id') || localStorage.getItem('clinic_id') || '';
  } catch {
    return '';
  }
}

async function copyValue(value, label, copiedText, failedText) {
  const copied = await copyTextSafe(value);
  if (copied) toast.success(String(copiedText || '').replace('{label}', label));
  else toast.error(failedText);
}

export function StaffTableCredentialAccess({ enabled, children }) {
  const { user } = useAuth();
  const allowed = !!enabled && canShowStaffTablePasswords(user);
  const [payload, setPayload] = useState(null);
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);
  const [stepUpToken, setStepUpToken] = useState('');
  const [stepUpExpires, setStepUpExpires] = useState(0);
  const [needStepUp, setNeedStepUp] = useState(false);

  useEffect(() => {
    if (!allowed) {
      setPayload(null);
      setReady(false);
      return undefined;
    }
    let cancelled = false;
    setReady(false);
    (async () => {
      const result = await crmAuthApi('staff-credentials', { auth: true, body: {} });
      if (cancelled) return;
      if (result.status === 200 && result.data?.ok) setPayload(result.data);
      else {
        setPayload({
          staff: [],
          clinic_id: fallbackClinicId(),
          login_url: clinicStaffLoginUrl(),
        });
      }
      setReady(true);
    })();
    return () => {
      cancelled = true;
      setStepUpToken('');
    };
  }, [allowed, tick]);

  useEffect(() => {
    if (!stepUpExpires) return undefined;
    const wait = Math.max(0, stepUpExpires - Date.now());
    const timer = setTimeout(() => {
      setStepUpToken('');
      setStepUpExpires(0);
    }, wait);
    return () => clearTimeout(timer);
  }, [stepUpExpires]);

  const recoverableById = useMemo(() => {
    const map = new Map();
    for (const member of payload?.staff || []) {
      map.set(String(member.user_id), !!(member.hasRecoverablePassword || member.recoverable));
    }
    return map;
  }, [payload]);

  const revealableById = useMemo(() => {
    const map = new Map();
    for (const member of payload?.staff || []) {
      map.set(String(member.user_id), member.canReveal !== false);
    }
    return map;
  }, [payload]);

  const value = {
    allowed,
    ready,
    loginUrl: payload?.login_url || clinicStaffLoginUrl(),
    clinicId: payload?.clinic_id || fallbackClinicId(),
    recoverableById,
    revealableById,
    stepUpToken: stepUpToken && stepUpExpires > Date.now() ? stepUpToken : '',
    needStepUp,
    setNeedStepUp,
    clearStepUp() {
      setStepUpToken('');
      setStepUpExpires(0);
      setNeedStepUp(true);
    },
    applyStepUp(token, expiresAt) {
      setStepUpToken(token);
      setStepUpExpires(Number(expiresAt) || Date.now() + 5 * 60 * 1000);
      setNeedStepUp(false);
    },
    reload() {
      setTick((n) => n + 1);
    },
  };

  return (
    <StaffTableCredentialContext.Provider value={value}>
      {children}
    </StaffTableCredentialContext.Provider>
  );
}

function useStaffTableCredentials() {
  return useContext(StaffTableCredentialContext);
}

export function StaffTableCredentialHeader() {
  const access = useStaffTableCredentials();
  const { t } = useTranslation();
  const [ownerPassword, setOwnerPassword] = useState('');
  const [confirming, setConfirming] = useState(false);
  if (!access?.allowed) return null;

  const copyLabel = t('settings.credentials.copy', 'Nusxa');
  const copiedText = t('settings.credentials.copied', '{label} nusxalandi');
  const failedText = t('settings.credentials.copyFailed', "Nusxalab bo'lmadi");
  const clinicLabel = t('settings.credentials.clinicId', 'Klinika ID');
  const loginLinkLabel = t('settings.credentials.loginLink', 'Kirish havolasi');
  const steppedUp = !!access.stepUpToken;

  const confirmOwner = async () => {
    setConfirming(true);
    try {
      const result = await crmAuthApi('credentials-step-up', { auth: true, body: { password: ownerPassword } });
      if (result.status === 200 && result.data?.step_up_token) {
        access.applyStepUp(result.data.step_up_token, result.data.expires_at);
        setOwnerPassword('');
      } else {
        toast.error(t('settings.credentials.stepUpFailed', "Joriy parol noto'g'ri"));
      }
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="mt-2 min-w-0 space-y-2" data-testid="staff-doctors-credential-header">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">{clinicLabel}</span>
        <span className="font-mono text-[12px] font-bold text-slate-800" data-testid="staff-doctors-clinic-id">
          {access.clinicId || '—'}
        </span>
        <button
          type="button"
          onClick={() => copyValue(access.clinicId, clinicLabel, copiedText, failedText)}
          disabled={!access.clinicId}
          className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-600 disabled:opacity-40"
        >
          <Copy className="h-3.5 w-3.5" />
          {copyLabel}
        </button>
        <button
          type="button"
          onClick={() => copyValue(access.loginUrl, loginLinkLabel, copiedText, failedText)}
          disabled={!access.loginUrl}
          data-testid="staff-doctors-login-url-copy"
          className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-600 disabled:opacity-40"
        >
          <Copy className="h-3.5 w-3.5" />
          {loginLinkLabel}
        </button>
      </div>
      {!steppedUp && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-2.5" data-testid="staff-table-step-up">
          <p className="text-[11px] font-semibold text-slate-600">
            {t('settings.credentials.stepUpHint', "Xodim parolini ko'rish uchun joriy parolingizni kiriting.")}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <PasswordInput
              value={ownerPassword}
              onChange={(e) => setOwnerPassword(e.target.value)}
              placeholder={t('settings.credentials.currentPassword', 'Joriy parol')}
              className="h-9 rounded-lg text-[12px]"
            />
            <Button
              type="button"
              disabled={confirming || !ownerPassword}
              onClick={confirmOwner}
              className="h-9 shrink-0 rounded-lg bg-slate-900 px-3 text-[12px] font-bold text-white"
            >
              {t('settings.credentials.stepUpConfirm', 'Tasdiqlash')}
            </Button>
          </div>
          {access.needStepUp ? (
            <p className="text-[11px] font-semibold text-amber-700">
              {t('settings.credentials.stepUpHint', "Xodim parolini ko'rish uchun joriy parolingizni kiriting.")}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function StaffTablePasswordCell({ userId, compact = false }) {
  const access = useStaffTableCredentials();
  const { t } = useTranslation();
  const [revealed, setRevealed] = useState(false);
  const [password, setPassword] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  const [nextPassword, setNextPassword] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => () => {
    setPassword('');
    setRevealed(false);
  }, []);

  if (!access?.allowed) return null;

  const recoverable = access.recoverableById.get(String(userId)) === true;
  const canReveal = access.revealableById.get(String(userId)) !== false;
  if (!access.ready) {
    return (
      <span className={`font-mono text-[11px] tracking-widest text-slate-400 ${compact ? 'mt-1.5 block' : ''}`}>
        ••••••••
      </span>
    );
  }
  if (!canReveal) {
    return (
      <span
        className={`font-mono text-[11px] tracking-widest text-slate-400 ${compact ? 'mt-1.5 block' : ''}`}
        data-testid="staff-table-password-masked"
      >
        ••••••••
      </span>
    );
  }
  const copyLabel = t('settings.credentials.copy', 'Nusxa');
  const copiedText = t('settings.credentials.copied', '{label} nusxalandi');
  const failedText = t('settings.credentials.copyFailed', "Nusxalab bo'lmadi");
  const passwordLabel = t('settings.credentials.password', 'Parol');

  const revealPassword = async () => {
    if (!recoverable) return '';
    if (!access.stepUpToken) {
      access.clearStepUp();
      return '';
    }
    if (password) return password;
    const result = await crmAuthApi('reveal-credential', {
      auth: true,
      body: { user_id: userId, step_up_token: access.stepUpToken },
    });
    if (isStepUpRequired(result)) {
      setPassword('');
      setRevealed(false);
      access.clearStepUp();
      return '';
    }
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
  };

  const copyPassword = async () => {
    const next = await revealPassword();
    if (!next) return;
    await copyValue(next, passwordLabel, copiedText, failedText);
  };

  const saveReset = async () => {
    if (nextPassword.trim().length < 8) {
      toast.error(t('settings.staff.errorMinPassword', "Parol kamida 8 ta belgidan iborat bo'lishi kerak!"));
      return;
    }
    setSaving(true);
    try {
      await base44.entities.User.update(userId, { password: nextPassword.trim() });
      toast.success(t('settings.credentials.passwordUpdated', 'Parol yangilandi'));
      setNextPassword('');
      setResetOpen(false);
      access.reload();
    } catch (error) {
      toast.error(error?.message || t('settings.credentials.passwordUpdateFailed', 'Parol saqlanmadi'));
    } finally {
      setSaving(false);
    }
  };

  if (!recoverable) {
    return (
      <div className={`min-w-0 ${compact ? 'mt-1.5' : ''}`} data-testid="staff-table-password-reset">
        {!resetOpen ? (
          <button
            type="button"
            onClick={() => setResetOpen(true)}
            className="text-[11px] font-bold text-amber-700 underline-offset-2 hover:underline"
          >
            {t('settings.credentials.resetPassword', 'Parolni yangilash')}
          </button>
        ) : (
          <div className="flex min-w-[9rem] flex-col gap-1.5">
            <PasswordInput
              value={nextPassword}
              onChange={(e) => setNextPassword(e.target.value)}
              placeholder={t('settings.credentials.newPassword', 'Yangi parol')}
              className="h-8 rounded-lg text-[12px]"
            />
            <Button
              type="button"
              disabled={saving}
              onClick={saveReset}
              className="h-8 rounded-lg bg-slate-900 px-2 text-[11px] font-bold text-white"
            >
              {t('settings.credentials.resetPassword', 'Parolni yangilash')}
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`flex min-w-0 items-center gap-1 ${compact ? 'mt-1.5' : ''}`} data-testid="staff-table-password-cell">
      <span className="font-mono text-[11px] font-bold tracking-widest text-slate-700">
        {revealed && password ? password : '••••••••'}
      </span>
      <button
        type="button"
        onClick={togglePassword}
        aria-label={revealed ? t('settings.credentials.hidePassword', 'Parolni yashirish') : t('settings.credentials.showPassword', "Parolni ko'rsatish")}
        data-testid="staff-table-password-eye"
        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600"
      >
        {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </button>
      <button
        type="button"
        onClick={copyPassword}
        data-testid="staff-table-password-copy"
        className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-1.5 text-[10px] font-bold text-slate-600"
      >
        <Copy className="h-3.5 w-3.5" />
        {copyLabel}
      </button>
    </div>
  );
}
