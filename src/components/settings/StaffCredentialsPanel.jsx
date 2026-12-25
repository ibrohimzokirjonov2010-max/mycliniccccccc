import { useEffect, useState } from 'react';
import { Copy, Eye, EyeOff, Users } from 'lucide-react';
import { crmAuthApi } from '@/api/supabaseClient';
import { base44 } from '@/api/base44Client';
import { useTranslation } from '@/i18n/LanguageContext';
import { copyTextSafe } from '@/lib/copyText';
import { clinicStaffLoginUrl, doctorCredentialsClipboardText } from '@/lib/clinicLoginUrl';
import { isStepUpRequired } from '@/lib/credentialStepUpClient';
import { toast } from 'sonner';
import { PasswordInput } from '@/components/ui/password-input';
import { Button } from '@/components/ui/button';

async function copyValue(value, copiedText, failedText) {
  const copied = await copyTextSafe(value);
  if (copied) toast.success(copiedText);
  else toast.error(failedText);
}

function StaffCredRow({ member, loginUrl, clinicId, t, onReset, stepUpToken, onNeedStepUp }) {
  const [revealed, setRevealed] = useState(false);
  const [password, setPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [nextPassword, setNextPassword] = useState('');
  const copyLabel = t('settings.credentials.copy', 'Nusxa');
  const failedText = t('settings.credentials.copyFailed', "Nusxalab bo'lmadi");
  const recoverable = !!(member.hasRecoverablePassword || member.recoverable);
  const canReveal = member.canReveal !== false;

  useEffect(() => () => {
    setPassword('');
    setRevealed(false);
  }, []);

  const revealPassword = async () => {
    if (!canReveal || !recoverable) return '';
    if (!stepUpToken) {
      onNeedStepUp?.();
      return '';
    }
    if (password) return password;
    const result = await crmAuthApi('reveal-credential', {
      auth: true,
      body: { user_id: member.user_id, step_up_token: stepUpToken },
    });
    if (isStepUpRequired(result)) {
      setPassword('');
      setRevealed(false);
      onNeedStepUp?.();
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

  const copyAll = async () => {
    const next = recoverable ? await revealPassword() : '';
    if (recoverable && !next) return;
    await copyValue(
      next
        ? doctorCredentialsClipboardText({ clinicId, username: member.username, password: next, loginUrl })
        : [`Kirish havolasi: ${loginUrl}`, `Klinika ID: ${clinicId}`, `Login: ${member.username || ''}`].join('\n'),
      t('settings.credentials.copiedAll', "Kirish ma'lumotlari nusxalandi"),
      failedText,
    );
  };

  const saveReset = async () => {
    if (nextPassword.trim().length < 8) {
      toast.error(t('settings.staff.errorMinPassword', "Parol kamida 8 ta belgidan iborat bo'lishi kerak!"));
      return;
    }
    setResetting(true);
    try {
      await base44.entities.User.update(member.user_id, { password: nextPassword.trim() });
      toast.success(t('settings.credentials.passwordUpdated', 'Parol yangilandi'));
      setNextPassword('');
      onReset?.();
    } catch (error) {
      toast.error(error?.message || t('settings.credentials.passwordUpdateFailed', 'Parol saqlanmadi'));
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2" data-testid="staff-credentials-row">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[13px] font-bold text-slate-900">{member.name || member.username}</div>
          <div className="font-mono text-[11px] text-slate-500">@{member.username || '—'}</div>
        </div>
        {canReveal ? (
        <button
          type="button"
          onClick={copyAll}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-600"
        >
          <Copy className="h-3.5 w-3.5" />
          {copyLabel}
        </button>
        ) : null}
      </div>
      <div className="grid gap-1.5 text-[12px]">
        <div className="flex justify-between gap-2"><span className="text-slate-400">{t('settings.credentials.clinicId', 'Klinika ID')}</span><span className="font-mono font-bold">{clinicId}</span></div>
        <div className="flex justify-between gap-2"><span className="text-slate-400">{t('settings.credentials.login', 'Login')}</span><span className="font-mono font-bold">{member.username}</span></div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">{t('settings.credentials.password', 'Parol')}</span>
          {!canReveal ? (
            <span className="font-mono font-bold tracking-widest text-slate-400">••••••••</span>
          ) : recoverable ? (
            <span className="inline-flex items-center gap-1 font-mono font-bold">
              {revealed && password ? password : '••••••••'}
              <button type="button" onClick={togglePassword} aria-label={revealed ? t('settings.credentials.hidePassword', 'Parolni yashirish') : t('settings.credentials.showPassword', "Parolni ko'rsatish")} className="text-slate-500">
                {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-amber-700">{t('settings.credentials.passwordHidden', "Parol ko'rsatilmaydi — yangilang")}</span>
          )}
        </div>
      </div>
      {canReveal && !recoverable && (
        <div className="flex flex-col gap-2 pt-1">
          <PasswordInput
            value={nextPassword}
            onChange={(e) => setNextPassword(e.target.value)}
            placeholder={t('settings.credentials.newPassword', 'Yangi parol')}
            className="h-11 rounded-xl text-[13px]"
          />
          <Button type="button" disabled={resetting} onClick={saveReset} className="h-11 w-full rounded-xl bg-slate-900 text-white text-[12px] font-bold">
            {t('settings.credentials.resetPassword', 'Parolni yangilash')}
          </Button>
        </div>
      )}
    </div>
  );
}

export default function StaffCredentialsPanel() {
  const { t } = useTranslation();
  const [payload, setPayload] = useState(null);
  const [tick, setTick] = useState(0);
  const [stepUpToken, setStepUpToken] = useState('');
  const [stepUpExpires, setStepUpExpires] = useState(0);
  const [ownerPassword, setOwnerPassword] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [needStepUp, setNeedStepUp] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await crmAuthApi('staff-credentials', { auth: true, body: {} });
      if (cancelled) return;
      if (result.status === 200 && result.data?.ok) setPayload(result.data);
      else setPayload({ staff: [], clinic_id: '', login_url: clinicStaffLoginUrl() });
    })();
    return () => {
      cancelled = true;
      setStepUpToken('');
      setOwnerPassword('');
    };
  }, [tick]);

  useEffect(() => {
    if (!stepUpExpires) return undefined;
    const wait = Math.max(0, stepUpExpires - Date.now());
    const timer = setTimeout(() => {
      setStepUpToken('');
      setStepUpExpires(0);
    }, wait);
    return () => clearTimeout(timer);
  }, [stepUpExpires]);

  const confirmOwner = async () => {
    setConfirming(true);
    try {
      const result = await crmAuthApi('credentials-step-up', { auth: true, body: { password: ownerPassword } });
      if (result.status === 200 && result.data?.step_up_token) {
        setStepUpToken(result.data.step_up_token);
        setStepUpExpires(Number(result.data.expires_at) || Date.now() + 5 * 60 * 1000);
        setOwnerPassword('');
        setNeedStepUp(false);
      } else {
        toast.error(t('settings.credentials.stepUpFailed', "Joriy parol noto'g'ri"));
      }
    } finally {
      setConfirming(false);
    }
  };

  const loginUrl = payload?.login_url || clinicStaffLoginUrl();
  const clinicId = payload?.clinic_id || '';
  const staff = payload?.staff || [];
  const steppedUp = !!stepUpToken && stepUpExpires > Date.now();

  return (
    <div data-testid="staff-credentials-panel" className="min-w-0 space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3 pb-4">
      <div className="flex items-center gap-2">
        <Users className="h-4 w-4 text-indigo-600" />
        <h4 className="text-[13px] font-bold text-slate-900">{t('settings.credentials.staffTitle', 'Xodimlar kirish ma\'lumotlari')}</h4>
      </div>
      <p className="text-[12px] font-semibold leading-snug text-slate-600">
        {t('settings.credentials.staffHint', "Har bir xodimga havola, Klinika ID, login va parolni yuborishingiz mumkin.")}
      </p>
      {!steppedUp && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3" data-testid="staff-credentials-step-up">
          <p className="text-[12px] font-semibold text-slate-600">{t('settings.credentials.stepUpHint', "Xodim parolini ko'rish uchun joriy parolingizni kiriting.")}</p>
          <PasswordInput
            value={ownerPassword}
            onChange={(e) => setOwnerPassword(e.target.value)}
            placeholder={t('settings.credentials.currentPassword', 'Joriy parol')}
            className="h-11 rounded-xl text-[13px]"
          />
          <Button type="button" disabled={confirming || !ownerPassword} onClick={confirmOwner} className="h-11 w-full rounded-xl bg-slate-900 text-white text-[12px] font-bold">
            {t('settings.credentials.stepUpConfirm', 'Tasdiqlash')}
          </Button>
          {needStepUp ? <p className="text-[11px] font-semibold text-amber-700">{t('settings.credentials.stepUpHint', "Xodim parolini ko'rish uchun joriy parolingizni kiriting.")}</p> : null}
        </div>
      )}
      <div className="rounded-lg border border-slate-100 bg-white px-2.5 py-1.5">
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{t('settings.credentials.loginUrl', 'CRM kirish havolasi')}</div>
        <div className="break-all font-mono text-[12px] font-bold text-slate-800">{loginUrl}</div>
      </div>
      {staff.length === 0 ? (
        <p className="text-[12px] text-slate-400">{t('settings.credentials.staffEmpty', "Xodimlar ro'yxati bo'sh")}</p>
      ) : staff.map((member) => (
        <StaffCredRow
          key={member.user_id}
          member={member}
          loginUrl={loginUrl}
          clinicId={clinicId}
          t={t}
          stepUpToken={steppedUp ? stepUpToken : ''}
          onNeedStepUp={() => {
            setStepUpToken('');
            setStepUpExpires(0);
            setNeedStepUp(true);
          }}
          onReset={() => setTick((n) => n + 1)}
        />
      ))}
    </div>
  );
}
