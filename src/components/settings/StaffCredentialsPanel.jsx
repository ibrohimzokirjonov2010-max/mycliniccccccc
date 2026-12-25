import { useEffect, useState } from 'react';
import { Copy, Eye, EyeOff, Users } from 'lucide-react';
import { crmAuthApi } from '@/api/supabaseClient';
import { base44 } from '@/api/base44Client';
import { useTranslation } from '@/i18n/LanguageContext';
import { copyTextSafe } from '@/lib/copyText';
import { clinicStaffLoginUrl, doctorCredentialsClipboardText } from '@/lib/clinicLoginUrl';
import { toast } from 'sonner';
import { PasswordInput } from '@/components/ui/password-input';
import { Button } from '@/components/ui/button';

async function copyValue(value, copiedText, failedText) {
  const copied = await copyTextSafe(value);
  if (copied) toast.success(copiedText);
  else toast.error(failedText);
}

function StaffCredRow({ member, loginUrl, clinicId, t, onReset }) {
  const [revealed, setRevealed] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [nextPassword, setNextPassword] = useState('');
  const copyLabel = t('settings.credentials.copy', 'Nusxa');
  const failedText = t('settings.credentials.copyFailed', "Nusxalab bo'lmadi");
  const password = member.password || '';
  const recoverable = !!member.recoverable && !!password;

  const copyAll = () => copyValue(
    recoverable
      ? doctorCredentialsClipboardText({
        clinicId,
        username: member.username,
        password,
        loginUrl,
      })
      : [
        `Kirish havolasi: ${loginUrl}`,
        `Klinika ID: ${clinicId}`,
        `Login: ${member.username || ''}`,
      ].join('\n'),
    t('settings.credentials.copiedAll', "Kirish ma'lumotlari nusxalandi"),
    failedText,
  );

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
        <button
          type="button"
          onClick={copyAll}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-600"
        >
          <Copy className="h-3.5 w-3.5" />
          {copyLabel}
        </button>
      </div>
      <div className="grid gap-1.5 text-[12px]">
        <div className="flex justify-between gap-2"><span className="text-slate-400">{t('settings.credentials.clinicId', 'Klinika ID')}</span><span className="font-mono font-bold">{clinicId}</span></div>
        <div className="flex justify-between gap-2"><span className="text-slate-400">{t('settings.credentials.login', 'Login')}</span><span className="font-mono font-bold">{member.username}</span></div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">{t('settings.credentials.password', 'Parol')}</span>
          {recoverable ? (
            <span className="inline-flex items-center gap-1 font-mono font-bold">
              {revealed ? password : '••••••••'}
              <button type="button" onClick={() => setRevealed((v) => !v)} aria-label={revealed ? t('settings.credentials.hidePassword', 'Parolni yashirish') : t('settings.credentials.showPassword', "Parolni ko'rsatish")} className="text-slate-500">
                {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-amber-700">{t('settings.credentials.passwordHidden', "Parol ko'rsatilmaydi — yangilang")}</span>
          )}
        </div>
      </div>
      {!recoverable && (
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

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await crmAuthApi('staff-credentials', { auth: true, body: {} });
      if (cancelled) return;
      if (result.status === 200 && result.data?.ok) setPayload(result.data);
      else setPayload({ staff: [], clinic_id: '', login_url: clinicStaffLoginUrl() });
    })();
    return () => { cancelled = true; };
  }, [tick]);

  const loginUrl = payload?.login_url || clinicStaffLoginUrl();
  const clinicId = payload?.clinic_id || '';
  const staff = payload?.staff || [];

  return (
    <div data-testid="staff-credentials-panel" className="min-w-0 space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3 pb-4">
      <div className="flex items-center gap-2">
        <Users className="h-4 w-4 text-indigo-600" />
        <h4 className="text-[13px] font-bold text-slate-900">{t('settings.credentials.staffTitle', 'Xodimlar kirish ma\'lumotlari')}</h4>
      </div>
      <p className="text-[12px] font-semibold leading-snug text-slate-600">
        {t('settings.credentials.staffHint', "Har bir xodimga havola, Klinika ID, login va parolni yuborishingiz mumkin.")}
      </p>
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
          onReset={() => setTick((n) => n + 1)}
        />
      ))}
    </div>
  );
}
