import { useState } from 'react';
import { crmAuthApi } from '@/api/supabaseClient';
import { useTranslation } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { googleClinicIdError, googleNameError, googlePhoneError } from '@/lib/googleSignup';
import { canonicalPhone } from '@/lib/phoneNumber';
import { CONSENT_VERSION } from '@/config/cardBinding';

function slugifyClinic(name = '') {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

const formatUzPhone = (raw = '') => {
  let digits = String(raw).replace(/\D/g, '');
  if (digits.length <= 3 && '998'.startsWith(digits)) return '+998';
  if (digits.startsWith('998')) digits = digits.slice(3);
  digits = digits.slice(0, 9);
  const parts = [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 7), digits.slice(7, 9)].filter(Boolean);
  return `+998${parts.length ? ` ${parts.join(' ')}` : ''}`;
};

export default function GoogleSignupFinish({ pending, plan, onDone, onError, signupV3 = false, onNeedsCard }) {
  const { t } = useTranslation();
  const [name, setName] = useState(pending?.profile?.name || '');
  const [phone, setPhone] = useState('+998');
  const [clinicName, setClinicName] = useState(pending?.profile?.name ? `${pending.profile.name}` : '');
  const [clinicId, setClinicId] = useState(slugifyClinic(pending?.profile?.name || ''));
  const [slugEdited, setSlugEdited] = useState(false);
  const [termsOk, setTermsOk] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (googleNameError(name)) {
      setError(t('login.googleNameError', 'Ismni kiriting'));
      return;
    }
    if (googlePhoneError(phone)) {
      setError(t('login.googlePhoneError', 'Telefon +998 XX XXX XX XX ko‘rinishida bo‘lsin'));
      return;
    }
    if (!signupV3 && (googleClinicIdError(clinicId) || !clinicName.trim())) {
      setError(t('login.googleClinicError', 'Klinika nomi va ID ni kiriting'));
      return;
    }
    if (signupV3 && !clinicName.trim()) {
      setError(t('login.googleClinicError', 'Klinika nomini kiriting'));
      return;
    }
    if (signupV3 && !termsOk) {
      setError('Davom etish uchun rozilik kerak');
      return;
    }
    setSaving(true);
    setError('');
    const result = await crmAuthApi('google-complete', {
      body: signupV3 ? {
        proof: pending.proof,
        name: name.trim(),
        phone: canonicalPhone(phone),
        clinic: { name: clinicName, plan },
        consent: true,
        auto_charge_consent: true,
        terms_version: CONSENT_VERSION,
      } : {
        proof: pending.proof,
        name: name.trim(),
        phone: canonicalPhone(phone),
        clinic: { id: clinicId, name: clinicName, plan },
      },
    });
    if (signupV3 && result.status === 200 && result.data?.needs_card && result.data?.signup_token) {
      setSaving(false);
      onNeedsCard?.({
        signupToken: result.data.signup_token,
        name: name.trim(),
        phone: canonicalPhone(phone),
        clinicName: clinicName.trim(),
      });
      return;
    }
    setSaving(false);
    if (result.status === 200 && result.data?.ok) {
      onDone?.(result.data);
      return;
    }
    const code = result.data?.error;
    const message = code === 'phone_taken'
      ? t('login.googlePhoneTaken', 'Bu telefon band')
      : code === 'clinic_taken'
        ? t('login.googleClinicTaken', 'Bu klinika ID band')
        : t('login.googleFailed', 'Google orqali kirib bo‘lmadi');
    setError(message);
    onError?.(message);
  };

  return (
    <form onSubmit={submit} className="space-y-3" data-testid="google-finish">
      <div>
        <h2 className="text-lg font-black text-slate-900">{t('login.googleFinish', 'Hisobni yakunlash')}</h2>
        <p className="text-xs font-medium text-slate-500">{pending?.profile?.email}</p>
      </div>
      <div className="space-y-1">
        <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400">{t('login.googleName', 'Ism')}</Label>
        <Input value={name} onChange={(event) => setName(event.target.value)} className="h-11 rounded-xl border-none bg-slate-50 font-semibold" />
      </div>
      <div className="space-y-1">
        <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400">{t('login.googlePhone', 'Telefon')}</Label>
        <Input value={phone} inputMode="tel" onChange={(event) => setPhone(formatUzPhone(event.target.value))} className="h-11 rounded-xl border-none bg-slate-50 font-semibold" />
      </div>
      <div className="space-y-1">
        <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400">{t('login.googleClinic', 'Klinika nomi')}</Label>
        <Input value={clinicName} onChange={(event) => {
          const value = event.target.value;
          setClinicName(value);
          if (!slugEdited) setClinicId(slugifyClinic(value));
        }} className="h-11 rounded-xl border-none bg-slate-50 font-semibold" />
      </div>
      {!signupV3 && (
        <div className="space-y-1">
          <Label className="uppercase text-[9px] font-black tracking-widest text-slate-400">{t('login.googleClinicId', 'Klinika ID')}</Label>
          <Input value={clinicId} onChange={(event) => { setSlugEdited(true); setClinicId(event.target.value.toLowerCase()); }} className="h-11 rounded-xl border-none bg-slate-50 font-semibold" />
        </div>
      )}
      {signupV3 && (
        <label className="flex items-start gap-2 text-[12px] font-semibold text-slate-600">
          <input type="checkbox" checked={termsOk} onChange={(event) => setTermsOk(event.target.checked)} className="mt-0.5 h-4 w-4 accent-teal-600" />
          <span>Foydalanish shartlari, Maxfiylik siyosati va har oylik avtomatik to‘lovga roziman</span>
        </label>
      )}
      {error ? <p className="text-xs font-bold text-rose-600">{error}</p> : null}
      <Button type="submit" disabled={saving} className="h-11 w-full rounded-xl bg-slate-900 font-black text-white">
        {t('login.googleConfirm', 'Tasdiqlash va kirish')}
      </Button>
    </form>
  );
}
