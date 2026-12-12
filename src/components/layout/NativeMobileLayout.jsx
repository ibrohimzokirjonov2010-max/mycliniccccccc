import { useState, useEffect, useRef, useMemo } from 'react';
import { BackClose } from '@/hooks/useBackClose';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Home, Users, Calendar, CalendarClock, Wallet, Menu, ChevronRight, Bell, Plus, X, LogOut,
  Stethoscope, Package, BarChart3, ClipboardList,
  AlertTriangle, Activity, Settings, Zap, UserPlus,
  TrendingDown, Wrench, Target, Camera, Lock
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { isPageBlocked } from '@/lib/pageAccess';
import { doctorMaySeeNav } from '@/lib/roleNav';
import { CLINIC_SESSION_EVENT, isPathLocked } from '@/lib/clinicPlan';
import { useClinicPlan } from '@/hooks/useFeature';
import { useClinic } from '@/lib/ClinicContext';
import { toast } from 'sonner';
import AdBanner from './AdBanner';
import { openQuickPatient } from '@/components/patients/QuickPatientModal';
import NotificationPanel from '../notifications/NotificationPanel';
import { notificationStore } from '@/lib/notificationStore';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { useTranslation } from '@/i18n/LanguageContext';
import ErrorBoundary from './ErrorBoundary';
import { Suspense, memo } from 'react';
import { ImplantIcon } from '@/components/ui/Icons';
import BackButton from '@/components/ui/BackButton';
import BranchSwitcher from '@/components/layout/BranchSwitcher';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { displayUserName } from '@/lib/utils';

// Specialized skeleton loader for premium page-to-page transitions
const InlineLoader = memo(() => (
  <div className="space-y-6 animate-pulse w-full pt-4 px-3">
    {/* Page Header placeholder */}
    <div className="flex items-center justify-between pb-2">
      <div className="space-y-2">
        <div className="h-6 w-36 bg-slate-200 rounded-lg"></div>
        <div className="h-3 w-24 bg-slate-100 rounded-md"></div>
      </div>
      <div className="w-8 h-8 bg-slate-200 rounded-xl"></div>
    </div>

    {/* Metrics Cards Grid placeholder */}
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {[1, 2].map(i => (
        <div key={i} className="p-5 bg-white border border-slate-100 rounded-2xl space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 bg-slate-100 rounded-xl"></div>
            <div className="w-12 h-5 bg-slate-100 rounded-full"></div>
          </div>
          <div className="space-y-2">
            <div className="h-3 w-20 bg-slate-100 rounded"></div>
            <div className="h-6 w-32 bg-slate-200 rounded-md"></div>
          </div>
        </div>
      ))}
    </div>

    {/* Large Table placeholder */}
    <div className="bg-white border border-slate-100 rounded-[2rem] p-6 space-y-6 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="h-5 w-40 bg-slate-200 rounded-md"></div>
      </div>
      <div className="space-y-3">
        {[1, 2, 3].map(i => (
          <div key={i} className="flex items-center justify-between py-3 border-b border-slate-50 last:border-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-slate-100 rounded-full"></div>
              <div className="space-y-1.5">
                <div className="h-3.5 w-36 bg-slate-200 rounded"></div>
                <div className="h-2.5 w-24 bg-slate-100 rounded"></div>
              </div>
            </div>
            <div className="space-y-2 text-right">
              <div className="h-3.5 w-24 bg-slate-200 rounded ml-auto"></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
));

const MENU_ITEMS_GEN = (t) => [
  // Clinical primary (stomatologist-first)
  { path: '/chairside', label: t('navigation.chairsideToday') || "Bugungi navbat", icon: CalendarClock, color: 'text-teal-600', bg: 'bg-teal-50', section: 'clinical' },
  { path: '/patients', label: t('navigation.patients'), icon: Users, color: 'text-blue-600', bg: 'bg-blue-50', section: 'clinical' },
  { path: '/appointments', label: t('navigation.appointments'), icon: Calendar, color: 'text-amber-600', bg: 'bg-amber-50', section: 'clinical' },
  { path: '/treatment-plans', label: t('navigation.treatmentPlans'), icon: ClipboardList, color: 'text-sky-600', bg: 'bg-sky-50', section: 'clinical' },
  { path: '/implants', label: t('navigation.implants'), icon: ImplantIcon, color: 'text-teal-600', bg: 'bg-teal-50', section: 'clinical' },
  { path: '/payments', label: t('navigation.payments') || "To'lovlar", icon: Wallet, color: 'text-emerald-600', bg: 'bg-emerald-50', section: 'clinical' },
  { path: '/debts', label: t('navigation.debts') || "Qarzlar", icon: Wallet, color: 'text-rose-700', bg: 'bg-rose-50', section: 'clinical' },
  // Admin / secondary
  { path: '/', label: t('navigation.dashboard'), icon: Home, color: 'text-slate-600', bg: 'bg-slate-50', section: 'admin' },
  { path: '/leads', label: t('navigation.leads'), icon: UserPlus, color: 'text-rose-600', bg: 'bg-rose-50', section: 'admin' },
  { path: '/cases', label: t('navigation.cases') || "Mening Keyslarim", icon: Camera, color: 'text-emerald-500', bg: 'bg-emerald-50', section: 'admin' },
  { path: '/treatment-tracking', label: t('navigation.treatmentTracking'), icon: Activity, color: 'text-green-600', bg: 'bg-green-50', section: 'admin' },
  { path: '/expenses', label: t('navigation.expenses'), icon: TrendingDown, color: 'text-red-600', bg: 'bg-red-50', section: 'admin' },
  { path: '/payroll', label: t('navigation.payroll'), icon: Wallet, color: 'text-purple-600', bg: 'bg-purple-50', section: 'admin' },
  { path: '/staff', label: t('navigation.staff') || 'Xodimlar', icon: Users, color: 'text-indigo-600', bg: 'bg-indigo-50', section: 'admin' },
  { path: '/services', label: t('navigation.services'), icon: Stethoscope, color: 'text-indigo-600', bg: 'bg-indigo-50', section: 'admin' },
  { path: '/inventory', label: t('navigation.inventory'), icon: Package, color: 'text-orange-600', bg: 'bg-orange-50', section: 'admin' },
  { path: '/technicians', label: t('navigation.technicians'), icon: Wrench, color: 'text-indigo-700', bg: 'bg-indigo-50', section: 'admin' },
  { path: '/recall', label: t('navigation.recalls'), icon: Bell, color: 'text-pink-600', bg: 'bg-pink-50', section: 'admin' },
  { path: '/marketing', label: t('navigation.marketing'), icon: Target, color: 'text-rose-600', bg: 'bg-rose-50', section: 'admin' },
  { path: '/reports', label: t('navigation.reports'), icon: BarChart3, color: 'text-cyan-600', bg: 'bg-cyan-50', section: 'admin' },
  { path: '/no-show', label: t('navigation.noShow'), icon: AlertTriangle, color: 'text-red-600', bg: 'bg-red-50', section: 'admin' },
  { path: '/settings', label: t('settings.title'), icon: Settings, color: 'text-slate-600', bg: 'bg-slate-50', section: 'admin' },
];



/**
 * Native Mobile Layout - Professional iOS/Android style
 */
const DRAWER_GROUPS = [
  { id: 'main', label: 'Asosiy' },
  { id: 'finance', label: 'Moliya' },
  { id: 'admin', label: 'Boshqaruv' },
];
const DRAWER_FINANCE = ['/payments', '/debts', '/expenses', '/payroll'];
const drawerGroupOf = (item) => (DRAWER_FINANCE.includes(item.path) ? 'finance' : item.section === 'admin' ? 'admin' : 'main');

export default function NativeMobileLayout({ children }) {
  const location = useLocation();
  const isPatientProfile = /^\/patients\/[^/]+$/.test(location.pathname);
  const navigate = useNavigate();
  const { user, isAdmin, isDoctor, logout } = useAuth();
  const { clinicName: drawerClinicNameRaw } = useClinic();
  const drawerClinicName = drawerClinicNameRaw && drawerClinicNameRaw !== 'ShifoCRM' ? drawerClinicNameRaw : '';
  const plan = useClinicPlan();
  const { t } = useTranslation();
  const [currentClinic, setCurrentClinic] = useState({ name: 'Klinika', logo: null });
  const [showMenu, setShowMenu] = useState(false);
  useEffect(() => { if (showMenu) toast.dismiss('implant-incomplete-notification'); }, [showMenu]);
  const [showQuickActions, setShowQuickActions] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const contentRef = useRef(null);
  const headerRef = useRef(null);
  const [headerH, setHeaderH] = useState(54);
  // Orqaga qaytganda scroll joyi tiklanadi, yangi sahifa tepadan boshlanadi
  useScrollRestoration(() => contentRef.current);
  const showBack = !['/', '/chairside', '/admin/dashboard', '/doctor/dashboard', '/patients', '/appointments', '/payments'].includes(location.pathname);
  const handleLogout = () => {
    if (!window.confirm('Chiqishni tasdiqlaysizmi?')) return;
    logout();
    setShowMenu(false);
    navigate('/login');
  };

  const updateUnread = () => {
    setUnreadCount(notificationStore.getUnreadCount());
  };

  useEffect(() => {
    updateUnread();
    window.addEventListener('notifications-updated', updateUnread);
    return () => window.removeEventListener('notifications-updated', updateUnread);
  }, []);

  useEffect(() => {
    const fetchClinic = async () => {
      try {
        const clinics = await base44.clinic.getAll();
        const currentClinicId = (localStorage.getItem('current_clinic_id') || '').toLowerCase();
        const clinic = clinics.find(c => (c.id || '').toLowerCase() === currentClinicId);

        if (clinic) {
          setCurrentClinic(clinic);
          return;
        }
        try {
          const cached = JSON.parse(localStorage.getItem('clinic_settings') || '{}');
          if (cached?.name) setCurrentClinic({ id: currentClinicId, name: cached.name });
        } catch { /* ignore */ }
      } catch (err) {
        console.error('Failed to fetch clinic in mobile layout:', err);
      }
    };
    fetchClinic();
    window.addEventListener(CLINIC_SESSION_EVENT, fetchClinic);
    return () => window.removeEventListener(CLINIC_SESSION_EVENT, fetchClinic);
  }, []);

  useEffect(() => {
    const el = headerRef.current;
    if (!el) return undefined;
    const measure = () => setHeaderH(el.offsetHeight || 54);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [location.pathname, showBack, currentClinic?.name]);

  // Track scroll for header blur effect
  useEffect(() => {
    const mainEl = contentRef.current;
    if (!mainEl) return;
    const handleScroll = () => {
      setIsScrolled(mainEl.scrollTop > 10);
    };
    // Initial check
    handleScroll();
    mainEl.addEventListener('scroll', handleScroll, { passive: true });
    return () => mainEl.removeEventListener('scroll', handleScroll);
  }, [location.pathname]);

  const filteredMenuItems = useMemo(() => {
    let items = MENU_ITEMS_GEN(t);
    
    // Role based filtering
    if (isDoctor) {
      items = items.filter(item => doctorMaySeeNav(user, item.path));
    }

    items = items.filter(item => !isPageBlocked(user, item.path));

    items = items.map((item) => ({ ...item, locked: isPathLocked(plan, item.path) }));
    
    // SuperAdmin hiding logic - only show 'System Admin' to user with username 'admin'
    if (user?.username !== 'admin') {
      items = items.filter(item => item.path !== '/super-admin');
    }
    
    return items;
  }, [isDoctor, user, t, plan]);

  const tabs = useMemo(() => [
    { path: '/', icon: Home, label: 'Bosh sahifa', color: '#1499AD', match: ['/', '/admin/dashboard', '/doctor/dashboard'] },
    { path: '/patients', icon: Users, label: t('navigation.patients'), color: '#1499AD' },
    { path: '/appointments', icon: Calendar, label: t('appointments.calendar'), color: '#1499AD' },
    { path: '/payments', icon: Wallet, label: t('navigation.payments'), color: '#1499AD' },
  ].filter((tab) => doctorMaySeeNav(user, tab.path) && !isPageBlocked(user, tab.path)), [t, user]);

  const quickActions = useMemo(() => [
    { path: '/patients', icon: Users, label: t('patients.addNew'), color: '#3b82f6', state: { openAddModal: true } },
    { path: '/appointments', icon: Calendar, label: t('appointments.addNew'), color: '#f59e0b', state: { openAddModal: true } },
    { path: '/payments', icon: Wallet, label: t('payments.income'), color: '#10b981', state: { openAddModal: true } },
    { path: '/payroll', icon: UserPlus, label: t('payroll.addDoctor'), color: '#00D084', state: { openAddDoctor: true } },
  ].filter((action) => doctorMaySeeNav(user, action.path) && !isPageBlocked(user, action.path)), [t, user]);

  // Page transition variants — 120fps optimized (GPU-only transform)
  const pageVariants = {
    initial: { opacity: 0, x: 12 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -8 }
  };

  return (
    <div 
      className="fixed inset-0 w-full max-w-none h-full bg-[#F8FAFC] overflow-hidden"
      style={{ position: 'fixed', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100dvh' }}
    >
      {/* iOS-style Premium Header — hidden on patient profile (owns a full-bleed teal header) */}
      {!isPatientProfile && (
      <header 
        ref={headerRef}
        data-testid="mobile-app-header"
        className={`fixed top-0 left-0 right-0 z-40 bg-white border-b border-slate-200/70 transition-shadow duration-300 ${
          isScrolled ? 'shadow-[0_2px_10px_rgba(15,23,42,0.06)]' : ''
        }`}
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="flex items-center justify-between min-h-[54px] h-auto w-full max-w-full min-w-0 box-border py-1 px-3 gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {showBack ? (
              <BackButton
                fallback={location.pathname.startsWith('/implants/') ? '/implants' : '/'}
                className="h-9 -ml-1 px-3 rounded-xl bg-white border-slate-200"
              />
            ) : (
                <div className="w-8 h-8 shrink-0 bg-white rounded-xl flex items-center justify-center shadow-sm overflow-hidden p-0 ring-1 ring-slate-100">
                    {currentClinic?.logo ? (
                        <img 
                            src={currentClinic.logo} 
                            alt="Logo" 
                            className="w-full h-full object-cover scale-110"
                        />
                    ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#1499AD] to-[#0E7A8A] rounded-xl flex items-center justify-center">
                            <Stethoscope className="w-4 h-4 text-white" />
                        </div>
                    )}
                </div>
            )}
            <div className="flex flex-col min-w-0">
              <span className="font-[900] text-[13px] text-slate-900 tracking-tight leading-tight line-clamp-2 whitespace-normal break-normal [overflow-wrap:normal] [word-break:normal] [hyphens:none]">{currentClinic?.name || 'Klinika'}</span>
              {!showBack && <BranchSwitcher compact />}
            </div>
          </div>
          
          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher variant="minimal" />
            <motion.button 
              whileTap={{ scale: 0.9 }}
              onClick={() => setShowNotifications(true)}
              className="w-9 h-9 flex items-center justify-center rounded-xl bg-white shadow-sm border border-slate-200/80 relative text-slate-600"
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 border-2 border-white rounded-full flex items-center justify-center text-[8px] font-black text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </motion.button>
            <motion.button 
              whileTap={{ scale: 0.9 }}
              onClick={() => setShowMenu(true)}
              aria-label="Menyu"
              className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-900 shadow-md shadow-slate-900/20 text-white"
            >
              <Menu className="w-[18px] h-[18px]" />
            </motion.button>
          </div>
        </div>
      </header>
      )}
 
      {/* Global Notifications Panel */}
      <NotificationPanel 
        isOpen={showNotifications} 
        onClose={() => setShowNotifications(false)} 
      />
 
      {/* Main Content with Page Transitions */}
      <main 
        ref={contentRef} 
        className="absolute inset-0 w-full min-w-0 overflow-y-auto overflow-x-auto no-scrollbar"
        style={{ 
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'contain',
          paddingTop: isPatientProfile
            ? 0
            : `${headerH}px`,
          paddingBottom: 'calc(54px + env(safe-area-inset-bottom, 0px))'
        }}
      >
        {/*
          Page shell must stay opacity:1. Animating opacity:0→1 races with Suspense
          remounts on heavy lazy routes (/implants, /treatment-plans) and can leave
          populated DOM invisible. Also never set style.transform here — it fights
          Framer Motion's x transform.
        */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            className="w-full min-w-0 max-w-full px-3"
            initial={{ x: 12 }}
            animate={{ x: 0 }}
            exit={{ x: -8 }}
            transition={{ duration: 0.14, ease: [0.25, 0.46, 0.45, 0.94] }}
            style={{ width: '100%' }}
          >
            <ErrorBoundary>
              <Suspense fallback={<InlineLoader />}>
                {children}
              </Suspense>
            </ErrorBoundary>
          </motion.div>
        </AnimatePresence>

        {/* Universal scroll spacer */}
        {!isPatientProfile && (
        <div className="h-10 w-full pointer-events-none shrink-0" aria-hidden="true" />
        )}
      </main>

      {/* iOS-style Native Bottom Navigation Bar */}
      <nav 
        className="fixed bottom-0 left-0 right-0 bg-white/90 backdrop-blur-2xl border-t border-slate-200/60 z-40 no-print shadow-[0_-2px_16px_rgba(0,0,0,0.03)]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="flex items-center justify-around min-h-[58px] px-1 relative">
          {tabs.map((tab) => {
            const isActive = tab.match ? tab.match.includes(location.pathname) : location.pathname === tab.path;
            const Icon = tab.icon;
            
            return (
              <button
                key={tab.path}
                onClick={() => navigate(tab.path)}
                className="relative flex flex-col items-center justify-center py-1 px-1 rounded-xl flex-1 h-full active:scale-95 transition-all duration-200"
              >
                {/* Premium sliding capsule indicator behind active button */}
                {isActive && (
                  <motion.div
                    layoutId="activeTabPill"
                    className="absolute inset-x-1 inset-y-1 bg-[#1499AD]/10 rounded-xl -z-10 border border-[#1499AD]/15"
                    transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                  />
                )}
                
                {/* Icon */}
                <motion.div
                  animate={{ 
                    scale: isActive ? 1.08 : 1,
                    y: isActive ? -1 : 0
                  }}
                  className="relative flex items-center justify-center"
                >
                  <Icon 
                    className="w-5 h-5 transition-colors duration-200 relative z-10"
                    style={{ color: isActive ? '#1499AD' : '#64748B' }}
                    strokeWidth={isActive ? 2.5 : 2}
                  />
                </motion.div>
                
                {/* Label */}
                <span 
                  className={`text-[11px] font-bold mt-0.5 max-w-full text-center whitespace-normal leading-tight ${
                    isActive ? 'text-[#1499AD]' : 'text-slate-400'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Floating Action Button (FAB) - only where specifically needed, hidden on main pages with their own buttons */}
      {isPatientProfile || ['/', '/admin/dashboard', '/doctor/dashboard', '/patients', '/appointments', '/payments', '/treatment-plans', '/settings', '/services', '/inventory', '/leads', '/payroll', '/reports'].includes(location.pathname) ? null : location.pathname === '/expenses' ? (
        <motion.button
          whileTap={{ scale: 0.92 }}
          onClick={() => window.dispatchEvent(new CustomEvent('open-expenses-add'))}
          className="fixed right-5 z-40 bg-gradient-to-br from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 rounded-full shadow-xl shadow-emerald-500/25 flex items-center justify-center text-white border-[3px] border-white active:scale-95 transition-transform"
          style={{ width: 48, height: 48, bottom: 'calc(env(safe-area-inset-bottom, 0px) + 58px)' }}
        >
          <Plus className="w-5 h-5 text-white stroke-[2.5]" />
        </motion.button>
      ) : location.pathname === '/cases' ? (
        <motion.button
          whileTap={{ scale: 0.92 }}
          onClick={() => window.dispatchEvent(new CustomEvent('open-cases-upload'))}
          className="fixed right-5 z-40 bg-gradient-to-br from-[#1499AD] to-[#0E7A8A] rounded-full shadow-xl shadow-[#1499AD]/40 flex items-center justify-center text-white border-[3px] border-white active:scale-95 transition-transform"
          style={{ width: 48, height: 48, bottom: 'calc(env(safe-area-inset-bottom, 0px) + 58px)' }}
        >
          <Camera className="w-5 h-5 text-white" />
        </motion.button>
      ) : location.pathname === '/implants' ? (
        <motion.button
          whileTap={{ scale: 0.92 }}
          onClick={() => window.dispatchEvent(new CustomEvent('open-implants-add'))}
          className="fixed right-5 z-40 bg-gradient-to-br from-indigo-500 to-violet-600 rounded-full shadow-xl shadow-indigo-500/30 flex items-center justify-center text-white border-[3px] border-white active:scale-95 transition-transform"
          style={{ width: 44, height: 44, bottom: 'calc(env(safe-area-inset-bottom, 0px) + 86px)' }}
        >
          <ImplantIcon className="w-5 h-5 text-white" />
        </motion.button>
      ) : null}

      <BackClose open={!!showQuickActions} onClose={() => setShowQuickActions(false)} />
      {/* Quick Actions Menu */}
      <AnimatePresence>
        {showQuickActions && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowQuickActions(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-[2px] z-40"
            />
            
            {/* Actions */}
            <motion.div
              initial={{ opacity: 0, scale: 0.85, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85, y: 10 }}
              transition={{ type: 'spring', stiffness: 400, damping: 28 }}
              className="fixed right-4 z-50 flex flex-col items-end gap-2"
              style={{ bottom: 'calc(max(env(safe-area-inset-bottom, 0px), 6px) + 72px)' }}
            >
              {quickActions.map((action, index) => (
                <motion.button
                  key={action.path}
                  initial={{ opacity: 0, x: 16, scale: 0.9 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 16, scale: 0.9 }}
                  transition={{ delay: index * 0.04, type: 'spring', stiffness: 400, damping: 25 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => {
                    navigate(action.path, { state: action.state });
                    setShowQuickActions(false);
                  }}
                  className="flex items-center gap-2.5 bg-white/95 backdrop-blur-md rounded-2xl pl-3.5 pr-2 py-2 shadow-lg shadow-black/10 border border-white/60 active:scale-95 transition-transform"
                >
                  <span className="text-[12px] font-bold text-slate-700 leading-none">{action.label}</span>
                  <div 
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-sm"
                    style={{ backgroundColor: action.color }}
                  >
                    <action.icon className="w-4 h-4 text-white" />
                  </div>
                </motion.button>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <BackClose open={!!showMenu} onClose={() => setShowMenu(false)} />
      {/* Full Screen Menu */}
      <AnimatePresence>
        {showMenu && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50"
          >
            {/* Backdrop */}
            <div 
              className="absolute inset-0 bg-black/50 backdrop-blur-sm"
              onClick={() => setShowMenu(false)}
            />
            
            {/* Menu Content */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed right-0 top-0 bottom-0 w-[75%] sm:w-[320px] bg-white shadow-2xl flex flex-col rounded-l-[2rem] overflow-hidden"
              data-testid="mobile-drawer"
            >
              {/* User header */}
              <div
                className="px-4 pb-3.5 border-b border-slate-100 flex items-start justify-between bg-white shrink-0 gap-2.5"
                style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 14px)' }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#14a39a] to-[#0b7f86] flex items-center justify-center text-white font-bold text-[20px] shrink-0 shadow-sm overflow-hidden">
                    {(user?.avatar_url || user?.photo || user?.avatar || user?.image) ? (
                      <img src={user.avatar_url || user.photo || user.avatar || user.image} alt={user.name} className="w-full h-full object-cover" />
                    ) : (
                      displayUserName(user, 'User')[0]?.toUpperCase() || 'U'
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[15px] font-extrabold text-[#0b1f44] whitespace-normal break-words leading-tight">{displayUserName(user, 'User')}</p>
                    <p className="text-[12px] font-bold text-slate-400 uppercase tracking-[0.08em] leading-tight mt-0.5">{user?.role === 'doctor' ? 'Yakka doktor' : 'Administrator'}</p>
                    {drawerClinicName && <p className="text-[12px] font-semibold text-slate-600 truncate mt-1 leading-tight">{drawerClinicName}</p>}
                    <p className="text-[11px] text-slate-400 leading-tight mt-0.5">Stomatologiya tizimi</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowMenu(false)}
                  aria-label="Yopish"
                  className="w-11 h-11 rounded-2xl bg-white border border-slate-200 text-slate-400 shadow-sm active:scale-90 transition-transform cursor-pointer shrink-0 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <nav className="flex-1 overflow-y-auto px-4 pt-3 pb-3 no-scrollbar bg-white" data-testid="mobile-drawer-nav">
                <button
                  type="button"
                  data-testid="mobile-drawer-tezkor"
                  onClick={() => { setShowMenu(false); openQuickPatient(); }}
                  className="w-full mb-3 flex items-center gap-3 pl-1.5 pr-3 h-12 rounded-2xl transition-all active:scale-[0.98] bg-amber-50/80 hover:bg-amber-100"
                >
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-gradient-to-br from-amber-400 to-orange-500">
                    <Zap className="w-[18px] h-[18px] text-white" />
                  </div>
                  <span className="flex-1 text-left text-[14px] font-bold tracking-tight truncate text-[#1e2a44]">Tezkor</span>
                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-[#1499AD] text-white shrink-0">Yangi</span>
                </button>
                {DRAWER_GROUPS.map((group, gi) => {
                  const items = filteredMenuItems.filter((it) => drawerGroupOf(it) === group.id);
                  if (!items.length) return null;
                  return (
                    <div key={group.id} className={gi > 0 ? 'mt-3 pt-3 border-t border-slate-100' : ''}>
                      <p className="px-1 pb-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-slate-400">{group.label}</p>
                      <div className="space-y-1.5">
                        {items.map((item) => {
                          const Icon = item.icon;
                          const isActive = location.pathname === item.path;
                          return (
                            <button
                              key={item.path}
                              onClick={() => { navigate(item.path); setShowMenu(false); }}
                              className={`w-full flex items-center gap-3 pl-1.5 pr-3 h-12 rounded-2xl transition-all active:scale-[0.98] ${
                                isActive ? 'bg-[#0f9a93] shadow-md shadow-[#0f9a93]/25' : 'bg-slate-50/80 hover:bg-slate-100'
                              }`}
                            >
                              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isActive ? 'bg-white' : item.bg}`}>
                                <Icon className={`w-[18px] h-[18px] ${isActive ? 'text-[#0f9a93]' : item.color}`} />
                              </div>
                              <span className={`flex-1 text-left text-[14px] font-bold tracking-tight truncate ${isActive ? 'text-white' : 'text-[#1e2a44]'}`}>
                                {item.label}
                              </span>
                              {item.locked ? (
                                <Lock className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} aria-label="Yopiq" />
                              ) : (
                                <ChevronRight className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Logout */}
                <div className="mt-4 pt-1">
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center justify-between pl-2 pr-4 h-14 bg-rose-50 hover:bg-rose-100/70 text-rose-600 rounded-2xl active:scale-[0.98] transition-all border-none cursor-pointer"
                    data-testid="mobile-drawer-logout"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center shrink-0">
                        <LogOut className="w-5 h-5" />
                      </div>
                      <span className="font-bold text-[15px]">Chiqish</span>
                    </div>
                    <ChevronRight className="w-4 h-4 opacity-60" />
                  </button>
                </div>
              </nav>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Advertisement Banner */}
      <AdBanner />
    </div>
  );
}
