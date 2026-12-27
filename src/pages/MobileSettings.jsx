import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Globe, LogOut, 
  Building2, Users, Bell,
  Clock, CheckCircle2, Layout as LayoutIcon,
  Trash2, KeyRound, Camera, ImagePlus, ChevronRight
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { callerWriteErrorText, userFacingWriteError } from '@/api/entityWrite';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Label } from '@/components/ui/label';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { useTranslation } from '@/i18n/LanguageContext';
import { toast } from 'sonner';
import { notificationStore } from '@/lib/notificationStore';
import {
  browserNotificationPermission,
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from '@/lib/browserNotification';
import { clinicNameInputValue, clinicNameSaveValue } from '@/lib/clinicNameSave';
import { useAuth } from '@/lib/AuthContext';
import { compressImage, validateImage } from '@/utils/imageUpload';
import TariffCard from '@/components/settings/TariffCard';
import BranchSettings from '@/components/settings/BranchSettings';
import WebsiteIntegrationSettings from '@/components/settings/WebsiteIntegrationSettings';
import StaffRolesPanel from '@/components/settings/StaffRolesPanel';
import OwnCredentialsCard from '@/components/settings/OwnCredentialsCard';
import StaffCredentialsPanel from '@/components/settings/StaffCredentialsPanel';
import {
  StaffTableCredentialAccess,
  StaffTableCredentialHeader,
  StaffTablePasswordCell,
} from '@/components/settings/StaffTableCredentialAccess';
import { useClinic } from '@/lib/ClinicContext';
import { normalizeWorkHours } from '@/lib/clinicHours';
import WeeklyScheduleEditor from '@/components/settings/WeeklyScheduleEditor';
import UnsavedChangesBar from '@/components/settings/UnsavedChangesBar';
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard';
import {
  canEditOwnSchedule,
  DEFAULT_STAFF_SCHEDULE,
  notifyScheduleSaved,
  scheduleWindowError,
  schedulesEqual,
} from '@/lib/staffSchedule';
import { scheduleFromClinic, workingHoursForClinicSave } from '@/lib/publicWorkingHours';
import ClinicWorkDaysSelector from '@/components/settings/ClinicWorkDaysSelector';
import { appearsOnSchedule, canToggleScheduleVisibility } from '@/lib/scheduleDoctors';
import { applyPhoneMask, readPhoneMaskChange } from '@/lib/utils';
import { commissionRateLabel } from '@/lib/clinicFinance';
import { canRevealClinicKey } from '@/lib/mobileAudit';
import { canSeeStaffCredentialSections } from '@/lib/credentialAccess';
import { omitSubscriptionControl } from '@/lib/subscriptionCancel';

const defaultSchedule = {
  monday: { active: true, start: '09:00', end: '18:00' },
  tuesday: { active: true, start: '09:00', end: '18:00' },
  wednesday: { active: true, start: '09:00', end: '18:00' },
  thursday: { active: true, start: '09:00', end: '18:00' },
  friday: { active: true, start: '09:00', end: '18:00' },
  saturday: { active: true, start: '09:00', end: '15:00' },
  sunday: { active: false, start: '09:00', end: '15:00' }
};

export default function MobileSettings() {
  const { t, language } = useTranslation();
  const navigate = useNavigate();
  const { user: authUser, isDoctor, isAdmin, setAuthData, logout } = useAuth();
  // Owner is not isAdmin (AuthContext keeps isAdmin as role === 'admin').
  // Staff/credential sections still treat owner as at least admin.
  const canSeeStaffSection = isAdmin || canSeeStaffCredentialSections(authUser);
  const { refresh: refreshClinic } = useClinic();
  
  const [currentUser, setCurrentUser] = useState(authUser || null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Doctor profile & password states
  const [myProfileForm, setMyProfileForm] = useState({
    name: '',
    phone: '',
    password: '',
    confirmPassword: '',
    currentPassword: ''
  });
  const [savingMyProfile, setSavingMyProfile] = useState(false);
  const [mySchedule, setMySchedule] = useState({
    1: { active: true, start: '09:00', end: '18:00' },
    2: { active: true, start: '09:00', end: '18:00' },
    3: { active: true, start: '09:00', end: '18:00' },
    4: { active: true, start: '09:00', end: '18:00' },
    5: { active: true, start: '09:00', end: '18:00' },
    6: { active: false, start: '09:00', end: '15:00' },
    0: { active: false, start: '09:00', end: '15:00' }
  });
  const [savingMySchedule, setSavingMySchedule] = useState(false);
  const [savedSchedule, setSavedSchedule] = useState(null);
  const [savedProfile, setSavedProfile] = useState({ name: '', phone: '' });
  const [showMySchedule, setShowMySchedule] = useState(false);
  const [showClinicForm, setShowClinicForm] = useState(false);

  // Admin states
  const [showStaffForm, setShowStaffForm] = useState(false);
  const [newStaff, setNewStaff] = useState({ full_name: '', role: 'Stomatolog' /* i18n-allow: stored specialty default */, commission: 40, password: '', phone: '' });
  const [showWorkingHours, setShowWorkingHours] = useState(false);
  const storedClinicNameRef = useRef('');
  const clinicNameTouchedRef = useRef(false);
  const [clinicData, setClinicData] = useState({
    name: '',
    phone: '',
    working_hours: defaultSchedule
  });

  const load = async () => {
    try {
      const userId = authUser?.id || localStorage.getItem('user_id');
      const clinicId = localStorage.getItem('current_clinic_id') || localStorage.getItem('clinic_id') || 'default_clinic';
      
      if (userId) {
        const foundUser = await base44.auth.getUserById(userId);
        if (foundUser) {
          setCurrentUser(foundUser);
          setMyProfileForm({
            name: foundUser.name || foundUser.full_name || '',
            phone: foundUser.phone ? applyPhoneMask(foundUser.phone) : '',
            password: '',
            currentPassword: '',
            confirmPassword: ''
          });
          if (foundUser.workingHours) {
            setMySchedule(foundUser.workingHours);
            setSavedSchedule(foundUser.workingHours);
          } else {
            setSavedSchedule(DEFAULT_STAFF_SCHEDULE);
          }
          setSavedProfile({
            name: foundUser.name || foundUser.full_name || '',
            phone: foundUser.phone ? applyPhoneMask(foundUser.phone) : '',
          });
        }
      }

      const clinicUsers = await base44.auth.getUsers(clinicId).catch(() => []);
      setUsers(clinicUsers || []);

      if (isAdmin) {
        const currentClinic = await base44.clinic.getCurrentClinic();
        if (currentClinic) {
          storedClinicNameRef.current = clinicNameInputValue(currentClinic.name);
          clinicNameTouchedRef.current = false;
          setClinicData({
            name: clinicNameInputValue(currentClinic.name),
            phone: currentClinic.phone || '',
            address: currentClinic.address || '',
            calendar_start_hour: currentClinic.calendar_start_hour,
            calendar_end_hour: currentClinic.calendar_end_hour,
            chairs_count: currentClinic.chairs_count ?? '',
            working_hours: currentClinic.working_hours || defaultSchedule
          });
        }
      }
    } catch (error) {
      console.error('Settings load error:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [authUser?.id, isAdmin, canSeeStaffSection]);

  // Profil rasmini yuklash (Mobile)
  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser?.id) return;

    const validation = validateImage(file, { maxSizeMB: 10 });
    if (!validation.valid) {
      toast.error(validation.error);
      return;
    }

    try {
      toast.loading(t('settings.photoUploading'), { id: "mob-avatar" });
      const compressed = await compressImage(file, { maxWidth: 500, maxHeight: 500, quality: 0.8 });
      
      const updateData = {
        avatar_url: compressed,
        avatar: compressed,
        photo: compressed,
        image: compressed
      };

      await base44.auth.updateUser(currentUser.id, updateData, { silent: true });
      
      const updatedUser = { ...currentUser, ...updateData };
      setCurrentUser(updatedUser);
      if (setAuthData) {
        setAuthData(updatedUser);
      }
      localStorage.setItem('user_data', JSON.stringify(updatedUser));
      
      toast.success(t('settings.photoSaved'), { id: "mob-avatar" });
    } catch (err) {
      console.error("Avatar upload error:", err);
      toast.error(t('settings.photoUploadError'), { id: "mob-avatar" });
    }
  };

  // Profil rasmini o'chirish (Mobile)
  const handleRemoveAvatar = async () => {
    if (!currentUser?.id) return;
    if (!window.confirm(t('settings.photoDeleteConfirm'))) return;

    try {
      toast.loading(t('settings.photoDeleting'), { id: "mob-avatar" });
      const updateData = {
        avatar_url: '',
        avatar: '',
        photo: '',
        image: ''
      };

      await base44.auth.updateUser(currentUser.id, updateData, { silent: true });
      
      const updatedUser = { ...currentUser, ...updateData };
      setCurrentUser(updatedUser);
      if (setAuthData) {
        setAuthData(updatedUser);
      }
      localStorage.setItem('user_data', JSON.stringify(updatedUser));
      
      toast.success(t('settings.photoDeleted'), { id: "mob-avatar" });
    } catch (err) {
      console.error("Avatar remove error:", err);
      toast.error(t('settings.photoDeleteError'), { id: "mob-avatar" });
    }
  };

  const saveClinicSettings = async () => {
    try {
      const clinicId = localStorage.getItem('current_clinic_id') || 'default_clinic';
      const hours = normalizeWorkHours(clinicData.calendar_start_hour, clinicData.calendar_end_hour);
      const chairs = Number.parseInt(clinicData.chairs_count, 10);
      await base44.clinic.updateClinic(clinicId, omitSubscriptionControl({
        ...clinicData,
        name: clinicNameSaveValue(storedClinicNameRef.current, clinicData.name, { touched: clinicNameTouchedRef.current }),
        calendar_start_hour: hours.start,
        calendar_end_hour: hours.end,
        working_hours: workingHoursForClinicSave({
          workingHours: clinicData.working_hours,
          days: scheduleFromClinic(clinicData).days,
          startHour: hours.start,
          endHour: hours.end,
        }),
        chairs_count: Number.isFinite(chairs) && chairs > 0 ? chairs : 1,
      }));
      if (refreshClinic) await refreshClinic();
      toast.success(t('settings.clinicSaved'));
    } catch (error) {
      toast.error(t('settings.saveFailed'));
    }
  };

  const addStaff = async () => {
    if (!newStaff.full_name.trim()) {
      toast.error(t('settings.enterName'));
      return;
    }
    if (!newStaff.password || newStaff.password.length < 8) {
      toast.error(t('settings.passwordMin'));
      return;
    }
    try {
      const cleanUsername = newStaff.full_name.toLowerCase().replace(/\s+/g, '.');
      await base44.auth.addUser({
        name: newStaff.full_name.trim(),
        username: cleanUsername,
        password: newStaff.password,
        phone: newStaff.phone?.trim() || '',
        role: 'doctor',
        specialty: newStaff.role || 'Stomatolog' /* i18n-allow: stored specialty default */,
        commission_rate: Number(newStaff.commission || 0),
        clinic_id: localStorage.getItem('current_clinic_id') || 'default_clinic'
      });
      setNewStaff({ full_name: '', role: 'Stomatolog' /* i18n-allow: stored specialty default */, commission: 40, password: '', phone: '' });
      setShowStaffForm(false);
      toast.success(t('settings.staffAdded'));
      load();
    } catch (e) {
      console.error(e);
      toast.error(t('settings.staffAddError'));
    }
  };



  const deleteStaff = async (id) => {
    if (window.confirm(t('settings.staffDeleteConfirm'))) {
      try {
        await base44.auth.deleteUser(id);
        toast.success(t('settings.staffDeleted'));
        await load();
      } catch (e) {
        toast.error(t('settings.deleteError'));
      }
    }
  };

  // Shifokor o'z profilini saqlashi (Ism, Telefon, Yangi parol)
  const handleSaveMyProfile = async (e) => {
    if (e) e.preventDefault();
    if (!currentUser?.id) return;
    if (!myProfileForm.name.trim()) {
      toast.error(t('settings.enterName'));
      return;
    }
    if (myProfileForm.password && myProfileForm.password.length < 8) {
      toast.error(t('settings.passwordMin'));
      return;
    }
    if (myProfileForm.password && myProfileForm.password !== myProfileForm.confirmPassword) {
      toast.error(t('settings.passwordMismatch'));
      return;
    }
    if (myProfileForm.password && !myProfileForm.currentPassword) {
      toast.error(t('remaining.api.currentPasswordRequired'));
      return;
    }

    setSavingMyProfile(true);
    try {
      const updatedFields = {
        name: myProfileForm.name.trim(),
        full_name: myProfileForm.name.trim(),
        phone: myProfileForm.phone?.trim() || ''
      };
      if (myProfileForm.password) {
        updatedFields.password = myProfileForm.password;
        updatedFields.current_password = myProfileForm.currentPassword;
      }

      await base44.auth.updateUser(currentUser.id, updatedFields, { silent: true });
      
      const updatedUser = { ...currentUser, ...updatedFields };
      delete updatedUser.password;
      setCurrentUser(updatedUser);
      if (setAuthData) {
        setAuthData(updatedUser);
      }
      localStorage.setItem('user_name', updatedFields.name);
      localStorage.setItem('user_data', JSON.stringify(updatedUser));
      
      if (myProfileForm.password) {
        toast.success(t('settings.profilePasswordSaved'));
      } else {
        toast.success(t('settings.profileSaved'));
      }
      setMyProfileForm(prev => ({ ...prev, password: '', confirmPassword: '', currentPassword: '' }));
      setSavedProfile({ name: myProfileForm.name.trim(), phone: myProfileForm.phone || '' });
      await load();
    } catch (err) {
      console.error('Error saving profile:', err);
      toast.error(userFacingWriteError(err, t('common.saveFailedRetry')));
    } finally {
      setSavingMyProfile(false);
    }
  };

  // Shifokor o'z ish vaqtlarini saqlashi
  const scheduleEditable = canEditOwnSchedule(currentUser, users);
  const scheduleDirty = scheduleEditable && savedSchedule && !schedulesEqual(mySchedule, savedSchedule);
  const profileDirty = (myProfileForm.name || '') !== (savedProfile.name || '')
    || (myProfileForm.phone || '') !== (savedProfile.phone || '')
    || Boolean(myProfileForm.password);
  const unsavedMessage = t('settings.schedule.unsaved');
  useUnsavedGuard(Boolean(scheduleDirty || profileDirty), t('settings.schedule.leaveWarning'));

  const handleSaveMySchedule = async () => {
    if (!currentUser?.id || !scheduleEditable) return;
    if (scheduleWindowError(mySchedule)) {
      toast.error(t('settings.schedule.endAfterStart'));
      return;
    }
    setSavingMySchedule(true);
    try {
      await base44.entities.User.update(currentUser.id, {
        ...currentUser,
        workingHours: mySchedule
      }, { silent: true });
      setSavedSchedule(mySchedule);
      notifyScheduleSaved();
      toast.success(t('settings.schedule.saved'));
      await load();
    } catch (err) {
      console.error('Error saving schedule:', err);
      toast.error(callerWriteErrorText(err, t('settings.schedule.saveError')));
    } finally {
      setSavingMySchedule(false);
    }
  };

  const testNotification = () => {
    const permission = browserNotificationPermission();
    if (permission === 'unsupported') {
      toast.error(t('settings.notificationsUnsupported'));
      return;
    }
    if (permission === 'default') {
      requestBrowserNotificationPermission().then((next) => {
        if (next === 'granted') triggerTest();
      });
    } else if (permission === 'granted') {
      triggerTest();
    } else {
      toast.error(t('settings.notificationsBlocked'));
    }
  };

  const triggerTest = () => {
    const title = t('settings.testNotificationTitle');
    const body = t('settings.testNotificationBody');

    showBrowserNotification(title, { body });
    notificationStore.add({ type: 'system', title, message: body });

    toast(body, {
      icon: '⏰',
      duration: 6000,
      style: { background: '#0f172a', color: '#fff', borderRadius: '1rem', padding: '1rem', fontWeight: 'bold' }
    });
  };

  const handleLogout = () => {
    if (!window.confirm(t('common.logoutConfirm'))) return;
    if (logout) logout();
    window.setTimeout(() => {
      if (!window.location.pathname.startsWith('/login')) {
        window.location.replace('/login');
      }
    }, 1200);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  const avatarSource = currentUser?.avatar_url || currentUser?.photo || currentUser?.avatar || currentUser?.image;

  return (
    <div className="min-h-screen bg-slate-50 overflow-x-clip max-w-full" style={{ paddingBottom: 'var(--mobile-dock-clearance)' }}>
      <UnsavedChangesBar
        visible={Boolean(scheduleDirty || profileDirty)}
        saving={savingMySchedule || savingMyProfile}
        message={unsavedMessage}
        saveLabel={t('settings.schedule.save')}
        cancelLabel={t('settings.schedule.cancel')}
        onSave={() => {
          if (profileDirty) handleSaveMyProfile();
          if (scheduleDirty) handleSaveMySchedule();
        }}
        onCancel={() => {
          if (savedSchedule) setMySchedule(savedSchedule);
          setMyProfileForm((prev) => ({ ...prev, name: savedProfile.name, phone: savedProfile.phone, password: '', confirmPassword: '', currentPassword: '' }));
        }}
      />
      {/* Header */}
      <div className="px-4 pt-4 pb-1">
        <div className="min-w-0">
          <h1 className="text-[22px] font-black text-slate-900">{t('settings.title')}</h1>
          <p className="text-[13px] text-slate-500 font-medium wrap-words">
            {t('settings.general')}
          </p>
        </div>
      </div>

      <div className="p-4 pt-3 space-y-3 overflow-x-clip">
        {/* User Profile Card */}
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100"
        >
          <div className="flex items-center gap-4">
            
            {/* 📸 Mobile Avatar Container */}
            <div className="relative group/avatar shrink-0">
              <div className="w-16 h-16 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-2xl flex items-center justify-center text-white text-xl font-black shadow-md shadow-emerald-200 overflow-hidden border border-white">
                {avatarSource ? (
                  <img src={avatarSource} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  currentUser?.name?.[0]?.toUpperCase() || currentUser?.full_name?.[0]?.toUpperCase() || 'U'
                )}
              </div>

              {/* Camera icon label */}
              <label 
                htmlFor="mobile-avatar-upload"
                className="absolute -bottom-1 -right-1 w-6 h-6 rounded-lg bg-slate-900 text-white flex items-center justify-center shadow-md active:scale-95 transition-transform cursor-pointer"
                title={t('common.uploadPhoto')}
              >
                <Camera className="w-3.5 h-3.5" />
              </label>
              <input 
                id="mobile-avatar-upload" 
                type="file" 
                accept="image/jpeg,image/png,image/webp" 
                className="hidden" 
                onChange={handleAvatarUpload} 
              />

              {/* Trash delete avatar */}
              {avatarSource && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  className="absolute -top-1 -right-1 w-5 h-5 rounded-md bg-rose-500 text-white flex items-center justify-center shadow-md"
                  title={t('common.deletePhoto')}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <h3 className="font-black text-lg text-slate-900 truncate">{currentUser?.name || currentUser?.full_name}</h3>
              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                <span className="inline-block px-2.5 py-0.5 bg-emerald-100 text-emerald-800 text-[12px] font-black uppercase rounded-full">
                  {isDoctor ? t('staff.roles.doctor') : t('staff.roles.admin')}
                </span>
                {currentUser?.specialty && (
                  <span className="text-[10px] font-bold text-slate-500 px-2 py-0.5 bg-slate-100 rounded-full">
                    {currentUser.specialty}
                  </span>
                )}
                {isDoctor && (
                  <span className="text-[10px] font-black text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
                    {commissionRateLabel(currentUser).unset ? t('settings.commissionUnset') : `${commissionRateLabel(currentUser).text} ${t('common.shareWord')}`}
                  </span>
                )}
              </div>
              <label 
                htmlFor="mobile-avatar-upload"
                className="inline-flex items-center gap-1.5 text-[13px] font-bold text-indigo-600 active:underline mt-1.5 min-h-[28px] cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
                {avatarSource ? t('common.replacePhoto') : t('common.uploadPhoto')}
              </label>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-300 shrink-0" />
          </div>
        </motion.div>

        {/* Shaxsiy ma'lumotlar va parolni yangilash */}
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 space-y-3"
        >
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-50">
            <KeyRound className="w-5 h-5 text-indigo-600" />
            <h3 className="font-bold text-[15px] text-slate-900 flex-1">{t('settings.profileSecurity')}</h3>
            <ChevronRight className="w-5 h-5 text-slate-300" />
          </div>

          {canToggleScheduleVisibility(currentUser) && (
            <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5" data-testid="owner-show-on-schedule">
              <span className="text-[13px] font-bold text-slate-700">{t('settings.staff.showOnSchedule')}</span>
              <input
                type="checkbox"
                checked={appearsOnSchedule(currentUser)}
                onChange={async (event) => {
                  const next = event.target.checked;
                  try {
                    await base44.auth.updateUser(currentUser.id, { show_on_schedule: next }, { silent: true });
                    const updatedUser = { ...currentUser, show_on_schedule: next };
                    setCurrentUser(updatedUser);
                    if (setAuthData) setAuthData(updatedUser);
                    toast.success(t('settings.roles.saved'));
                  } catch (error) {
                    toast.error(userFacingWriteError(error, t('common.saveFailedRetry')));
                  }
                }}
              />
            </label>
          )}
          <OwnCredentialsCard username={currentUser?.username || authUser?.username} />
          {(isAdmin || currentUser?.role === 'owner' || currentUser?.role === 'admin' || authUser?.role === 'owner') && (
            <StaffCredentialsPanel />
          )}

          <form onSubmit={handleSaveMyProfile} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-[11px] uppercase font-black text-slate-400 tracking-widest ml-1 block">{t('settings.fullNameRequired')}</Label>
              <Input 
                value={myProfileForm.name} 
                onChange={e => setMyProfileForm({ ...myProfileForm, name: e.target.value })}
                className="h-11 rounded-xl font-bold bg-slate-50 border-slate-100" 
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] uppercase font-black text-slate-400 tracking-widest ml-1 block">{t('settings.phoneNumber')}</Label>
              <Input 
                type="tel"
                inputMode="tel"
                value={applyPhoneMask(myProfileForm.phone || '')} 
                onChange={e => setMyProfileForm({ ...myProfileForm, phone: readPhoneMaskChange(myProfileForm.phone || '', e) })}
                placeholder="+998 90 123 45 67"
                className="h-11 rounded-xl font-bold bg-slate-50 border-slate-100" 
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] uppercase font-black text-slate-400 tracking-widest ml-1 block">{t('settings.credentials.currentPassword')}</Label>
              <PasswordInput
                placeholder={t('settings.credentials.currentPassword')}
                value={myProfileForm.currentPassword || ''}
                onChange={e => setMyProfileForm({ ...myProfileForm, currentPassword: e.target.value })}
                className="h-11 rounded-xl text-[14px] bg-slate-50 border-slate-100"
              />
            </div>
            <div className="grid grid-cols-1 gap-2 pt-1 min-[390px]:grid-cols-2">
              <div className="min-w-0 space-y-1">
                <Label className="text-[11px] uppercase font-black text-slate-400 tracking-widest ml-1 block">{t('settings.newPassword')}</Label>
                <PasswordInput
                  placeholder={t('settings.newPassword')}
                  value={myProfileForm.password}
                  onChange={e => setMyProfileForm({ ...myProfileForm, password: e.target.value })}
                  className="h-11 rounded-xl text-[14px] bg-slate-50 border-slate-100" 
                />
              </div>
              <div className="min-w-0 space-y-1">
                <Label className="text-[11px] uppercase font-black text-slate-400 tracking-widest ml-1 block">{t('settings.confirmPassword')}</Label>
                <PasswordInput
                  placeholder={t('settings.reenterPassword')}
                  value={myProfileForm.confirmPassword}
                  onChange={e => setMyProfileForm({ ...myProfileForm, confirmPassword: e.target.value })}
                  className="h-11 rounded-xl text-[14px] bg-slate-50 border-slate-100" 
                />
              </div>
            </div>
            <Button 
              type="submit" 
              disabled={savingMyProfile}
              className="w-full h-12 bg-gradient-to-r from-emerald-500 to-teal-700 hover:opacity-95 text-white rounded-xl font-bold text-[14px] mt-2"
            >
              {savingMyProfile ? t('common.saving') : t('settings.saveProfilePassword')}
            </Button>
          </form>
        </motion.div>

        {/* Shifokor uchun: Ish jadvali (Schedule) */}
        {isDoctor && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100"
            data-testid="my-working-hours"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">{t('settings.schedule.mobileTitle')}</h3>
                  <p className="text-[11px] text-slate-400">{scheduleEditable ? t('settings.schedule.manage') : t('settings.schedule.ownerSets')}</p>
                </div>
              </div>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => setShowMySchedule(!showMySchedule)}
                className="rounded-xl font-bold text-xs"
              >
                {showMySchedule ? t('settings.schedule.close') : (scheduleEditable ? t('settings.schedule.edit') : t('settings.schedule.view'))}
              </Button>
            </div>

            {showMySchedule && (
              <div className="mt-4 pt-4 border-t border-slate-50 space-y-3" style={{ paddingBottom: 'var(--mobile-dock-clearance)' }}>
                <WeeklyScheduleEditor
                  schedule={mySchedule}
                  onChange={setMySchedule}
                  readOnly={!scheduleEditable}
                  compact
                  t={t}
                />
                {scheduleEditable && (
                  <Button 
                    onClick={handleSaveMySchedule}
                    disabled={savingMySchedule}
                    className="w-full h-10 bg-indigo-600 text-white rounded-xl font-bold text-xs mt-2"
                  >
                    {savingMySchedule ? t('settings.schedule.saving') : t('settings.schedule.saveSchedule')}
                  </Button>
                )}
              </div>
            )}
          </motion.div>
        )}

        {/* Settings list (grouped) */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="bg-white rounded-3xl shadow-sm border border-slate-100 divide-y divide-slate-100 overflow-hidden"
        >
          <div className="flex items-center gap-3 px-4 py-3 min-h-[64px] min-w-0">
            <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 shrink-0"><Globe className="w-5 h-5" /></div>
            <div className="flex-1 min-w-0">
              <h3 className="font-bold text-slate-900 text-[14px]">{t('settings.languageRow')}</h3>
              <p className="text-[13px] leading-snug text-slate-400">{t('settings.chooseLanguage')}</p>
            </div>
            <div className="shrink-0"><LanguageSwitcher /></div>
          </div>
          <div className="flex items-center gap-3 px-4 py-3 min-h-[64px] min-w-0">
            <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center text-amber-600 shrink-0"><Bell className="w-5 h-5" /></div>
            <div className="flex-1 min-w-0">
              <h3 className="font-bold text-slate-900 text-[14px]">{t('settings.notifications')}</h3>
              <p className="text-[13px] leading-snug text-slate-400">{t('settings.checkReminders')}</p>
            </div>
            <button type="button" onClick={testNotification} aria-label={t('settings.testNotificationAria')} className="shrink-0 h-10 px-3 rounded-xl bg-slate-100 text-slate-700 text-[12px] font-bold whitespace-nowrap">
              {t('settings.testNotification')}
            </button>
          </div>
          {isAdmin && (
            <>
              <button type="button" onClick={() => navigate('/sms-settings')} className="w-full text-left flex items-center gap-3 px-4 py-3 min-h-[64px] min-w-0 active:bg-slate-50">
                <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center shrink-0"><Bell className="w-5 h-5 text-purple-600" /></div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-slate-900 text-[14px]">{t('settings.smsSettings')}</h3>
                  <p className="text-[13px] leading-snug text-slate-400">{t('settings.smsSettingsHint')}</p>
                </div>
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                <ChevronRight className="w-5 h-5 text-slate-300 shrink-0" />
              </button>
              <button type="button" onClick={() => navigate('/public-page')} className="w-full text-left flex items-center gap-3 px-4 py-3 min-h-[64px] min-w-0 active:bg-slate-50">
                <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shrink-0"><LayoutIcon className="w-5 h-5" /></div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-slate-900 text-[14px]">{t('settings.clinicPage')}</h3>
                  <p className="text-[13px] leading-snug text-slate-400">{t('settings.clinicPageHint')}</p>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-300 shrink-0" />
              </button>
              <div>
                <button type="button" onClick={() => setShowClinicForm(v => !v)} className="w-full text-left flex items-center gap-3 px-4 py-3 min-h-[64px] min-w-0 active:bg-slate-50">
                  <div className="w-10 h-10 bg-slate-900 rounded-xl flex items-center justify-center text-white shrink-0"><Building2 className="w-5 h-5" /></div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-slate-900 text-[14px]">{t('settings.clinicSettings')}</h3>
                    <p className="text-[13px] leading-snug text-slate-400">{t('settings.clinicSettingsHint')}</p>
                  </div>
                  <ChevronRight className={`w-5 h-5 text-slate-300 shrink-0 transition-transform ${showClinicForm ? 'rotate-90' : ''}`} />
                </button>
                {showClinicForm && (
                  <div className="px-4 pb-4 space-y-3">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">{t('settings.clinicName')}</Label>
                      <Input value={clinicData.name} onChange={e => { clinicNameTouchedRef.current = true; setClinicData({...clinicData, name: e.target.value}); }} className="h-11 rounded-xl bg-slate-50 border-none font-bold text-slate-900" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">{t('common.phone')}</Label>
                      <Input value={clinicData.phone} onChange={e => setClinicData({...clinicData, phone: e.target.value})} placeholder="+998..." className="h-11 rounded-xl bg-slate-50 border-none font-bold text-slate-900" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">{t('common.address')}</Label>
                      <Input value={clinicData.address || ''} onChange={e => setClinicData({...clinicData, address: e.target.value})} placeholder={t('settings.clinicAddress')} className="h-11 rounded-xl bg-slate-50 border-none font-bold text-slate-900" />
                    </div>
                    <div className="space-y-1" data-testid="mobile-settings-work-hours">
                      <Label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">{t('settings.workHoursCalendar')}</Label>
                      <div className="flex items-center gap-2 min-w-0">
                        <select aria-label={t('settings.workStart')} value={normalizeWorkHours(clinicData.calendar_start_hour, clinicData.calendar_end_hour).start} onChange={e => setClinicData({...clinicData, calendar_start_hour: Number(e.target.value)})} className="min-w-0 flex-1 h-11 rounded-xl bg-slate-50 border-none font-bold text-slate-900 px-3">
                          {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
                        </select>
                        <span className="text-slate-400 font-bold shrink-0">—</span>
                        <select aria-label={t('settings.workEnd')} value={normalizeWorkHours(clinicData.calendar_start_hour, clinicData.calendar_end_hour).end} onChange={e => setClinicData({...clinicData, calendar_end_hour: Number(e.target.value)})} className="min-w-0 flex-1 h-11 rounded-xl bg-slate-50 border-none font-bold text-slate-900 px-3">
                          {Array.from({ length: 24 }, (_, i) => i + 1).map(h => <option key={h} value={h}>{h === 24 ? '00:00' : `${String(h).padStart(2, '0')}:00`}</option>)}
                        </select>
                      </div>
                      <ClinicWorkDaysSelector
                        days={scheduleFromClinic(clinicData).days}
                        language={language}
                        t={t}
                        compact
                        onChange={(days) => {
                          const hours = normalizeWorkHours(clinicData.calendar_start_hour, clinicData.calendar_end_hour);
                          setClinicData({
                            ...clinicData,
                            working_hours: workingHoursForClinicSave({
                              workingHours: clinicData.working_hours,
                              days,
                              startHour: hours.start,
                              endHour: hours.end,
                            }),
                          });
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">{t('settings.chairsCount')}</Label>
                      <Input type="number" min={1} max={50} value={clinicData.chairs_count ?? ''} onChange={e => setClinicData({...clinicData, chairs_count: e.target.value === '' ? '' : Math.max(1, Math.min(50, Number.parseInt(e.target.value, 10) || 1))})} placeholder="1" className="h-11 rounded-xl bg-slate-50 border-none font-bold text-slate-900" />
                    </div>
                    <Button type="button" onClick={saveClinicSettings} className="w-full rounded-xl h-11 bg-emerald-600 hover:bg-emerald-700 font-bold text-[13px]">{t('common.save')}</Button>
                  </div>
                )}
              </div>
            </>
          )}
        </motion.div>

        {isAdmin && (
          <div className="space-y-3 overflow-x-hidden min-w-0">
            <div className="overflow-x-hidden min-w-0">
              <WebsiteIntegrationSettings />
            </div>
            <div className="overflow-x-hidden min-w-0">
              <BranchSettings />
            </div>
            <StaffRolesPanel users={users} currentUserId={authUser?.id} onChanged={load} />
          </div>
        )}

        {canRevealClinicKey(currentUser?.role || authUser?.role) && <TariffCard />}

        {/* Staff credential section: admin, or owner treated as admin for this section only */}
        {canSeeStaffSection && (
          <>
            {/* Staff Management (Admin Only) */}
            <StaffTableCredentialAccess enabled={canSeeStaffSection}>
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.22 }}
              className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100"
            >
              <div className="mb-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600">
                      <Users className="w-5 h-5" />
                    </div>
                    <h3 className="font-bold text-slate-900 text-sm">{t('settings.staffManagement')}</h3>
                  </div>
                  <Button size="sm" onClick={() => setShowStaffForm(!showStaffForm)} className="rounded-xl font-bold text-xs">
                    {t('settings.addStaffShort')}
                  </Button>
                </div>
                <StaffTableCredentialHeader />
              </div>

              {showStaffForm && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="bg-slate-50 rounded-2xl p-4 mb-4 space-y-3 border border-slate-100"
                >
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">{t('settings.fio')}</Label>
                    <Input 
                      placeholder="Dr. Alisher" 
                      value={newStaff.full_name}
                      onChange={e => setNewStaff({...newStaff, full_name: e.target.value})}
                      className="h-11 rounded-xl bg-white border-slate-200 font-medium"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">{t('settings.position')}</Label>
                      <Input 
                        placeholder={t('settings.defaultSpecialty')} 
                        value={newStaff.role}
                        onChange={e => setNewStaff({...newStaff, role: e.target.value})}
                        className="h-11 rounded-xl bg-white border-slate-200 font-medium"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">{t('settings.commissionPct')}</Label>
                      <Input 
                        type="number"
                        placeholder="40" 
                        value={newStaff.commission === 0 || newStaff.commission === '' ? '' : newStaff.commission}
                        onChange={e => {
                          const val = e.target.value;
                          setNewStaff({...newStaff, commission: val === '' ? '' : Number(val)});
                        }}
                        className="h-11 rounded-xl bg-white border-slate-200 font-medium"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">{t('common.password')}</Label>
                      <PasswordInput
                        placeholder="••••••••" 
                        autoComplete="new-password"
                        value={newStaff.password}
                        onChange={e => setNewStaff({...newStaff, password: e.target.value})}
                        className="h-11 rounded-xl bg-white border-slate-200 font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">{t('common.phone')}</Label>
                      <Input 
                        type="tel"
                        placeholder="+998..." 
                        value={newStaff.phone}
                        onChange={e => setNewStaff({...newStaff, phone: e.target.value})}
                        className="h-11 rounded-xl bg-white border-slate-200 font-medium text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={() => setShowStaffForm(false)} 
                      className="flex-1 h-11 rounded-xl font-bold text-xs"
                    >
                      {t('common.cancel')}
                    </Button>
                    <Button 
                      onClick={addStaff} 
                      className="flex-1 h-11 rounded-xl bg-slate-900 text-white font-bold text-xs"
                    >
                      {t('common.save')}
                    </Button>
                  </div>
                </motion.div>
              )}

              <div className="space-y-2">
                {users.map(u => (
                  <div key={u.id} className="flex items-start justify-between gap-2 p-3 bg-slate-50 rounded-2xl min-w-0">
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm text-slate-900 break-words">{u.name || u.full_name}</p>
                      <p className="text-xs text-slate-500 break-words">{u.specialty || u.role || 'Shifokor'}</p>
                      <span className="block text-[10px] font-mono text-slate-400 break-all">Login: {u.username || '—'}</span>
                      <StaffTablePasswordCell userId={u.id} compact />
                      <span className="mt-1.5 inline-flex max-w-full text-xs font-black bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-full">
                        <span className={commissionRateLabel(u).unset ? 'font-semibold text-slate-400' : undefined}>
                          {commissionRateLabel(u).text}
                        </span>
                      </span>
                    </div>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-8 w-8 shrink-0 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl"
                      onClick={() => deleteStaff(u.id)}
                      title={t('common.delete')}
                    >
                      <Trash2 className="w-4 h-4 text-rose-400" />
                    </Button>
                  </div>
                ))}
                {users.length === 0 && (
                  <p className="text-sm text-slate-400 text-center py-4">{t('settings.noStaff')}</p>
                )}
              </div>
            </motion.div>
            </StaffTableCredentialAccess>
          </>
        )}

        <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100">
          <Button
            variant="outline"
            data-testid="mobile-settings-logout"
            onClick={handleLogout}
            className="w-full h-12 rounded-xl font-bold text-rose-600 border-rose-200 hover:bg-rose-50"
          >
            <LogOut className="w-4 h-4 mr-1.5" /> {t('settings.logout')}
          </Button>
        </div>
      </div>


    </div>
  );
}
