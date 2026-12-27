import { useState, useEffect, useMemo, useRef, memo } from 'react';
import { BackClose } from '@/hooks/useBackClose';
import { motion } from 'framer-motion';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, CalendarDays, CalendarClock, UserPlus, CreditCard,
  Stethoscope, Package, BarChart3, ClipboardList, Bell, AlertTriangle,
  Activity, Wallet, Settings, ChevronLeft, ChevronRight, ChevronDown, Zap, TrendingDown,
  LogOut, Target, Camera, Lock, Wrench
} from 'lucide-react';
import { cn, displayUserName } from '@/lib/utils';
import { base44 } from '@/api/base44Client';
import { useTranslation } from '@/i18n/LanguageContext';
import { useAuth } from '@/lib/AuthContext';
import { isPageBlocked } from '@/lib/pageAccess';
import { staffMaySeeNav } from '@/lib/roleNav';
import { useClinicPlan } from '@/hooks/useFeature';
import { isPathLocked } from '@/lib/clinicPlan';
import { prefetchModuleData } from '@/utils/prefetcher';
import { ImplantIcon } from '@/components/ui/Icons';
import ShifoCrmLogo from '@/components/ui/ShifoCrmLogo';
import { openQuickPatient } from '@/components/patients/QuickPatientModal';

/**
 * Navigation menu items configuration
 * Each item defines a route with its label and icon
 */
const NAV_GROUPS = [
  { id: 'main', labelKey: 'common.main' },
  { id: 'care', labelKey: 'navigation.care' },
  { id: 'money', labelKey: 'common.finance' },
  { id: 'marketing', labelKey: 'navigation.marketing' },
  { id: 'manage', labelKey: 'navigation.manage' },
];

const getMenuItems = (t) => [
  { path: '/', label: t('navigation.dashboard'), icon: LayoutDashboard, group: 'main' },
  { path: '/chairside', label: t('navigation.chairsideToday'), icon: CalendarClock, group: 'main' },
  { path: '/appointments', label: t('navigation.appointments'), icon: CalendarDays, group: 'main' },
  { path: '/patients', label: t('navigation.patients'), icon: Users, group: 'care' },
  { path: '/treatment-plans', label: t('navigation.treatmentPlans'), icon: ClipboardList, group: 'care' },
  { path: '/implants', label: t('navigation.implants'), icon: ImplantIcon, group: 'care' },
  { path: '/recall', label: t('navigation.recalls'), icon: Bell, group: 'care' },
  { path: '/no-show', label: t('navigation.noShow'), icon: AlertTriangle, group: 'care' },
  { path: '/treatment-tracking', label: t('navigation.treatmentTracking'), icon: Activity, group: 'care' },
  { path: '/cases', label: t('navigation.cases'), icon: Camera, group: 'care' },
  { path: '/payments', label: t('navigation.payments'), icon: CreditCard, group: 'money' },
  { path: '/debts', label: t('navigation.debts'), icon: Wallet, group: 'money' },
  { path: '/expenses', label: t('navigation.expenses'), icon: TrendingDown, group: 'money' },
  { path: '/payroll', label: t('navigation.payroll'), icon: Wallet, group: 'money' },
  { path: '/leads', label: t('navigation.leads'), icon: UserPlus, group: 'marketing' },
  { path: '/marketing', label: t('navigation.marketing'), icon: Target, group: 'marketing' },
  { path: '/staff', label: t('navigation.staff'), icon: Users, group: 'manage' },
  { path: '/services', label: t('navigation.services'), icon: Stethoscope, group: 'manage' },
  { path: '/inventory', label: t('navigation.inventory'), icon: Package, group: 'manage' },
  { path: '/technicians', label: t('navigation.technicians'), icon: Wrench, group: 'manage' },
  { path: '/reports', label: t('navigation.reports'), icon: BarChart3, group: 'manage' },
  { path: '/settings', label: t('navigation.settings'), icon: Settings, group: 'settings' },
];

/**
 * Sidebar Component
 * 
 * Responsive sidebar navigation for the dental clinic management system.
 * Supports both desktop (collapsible) and mobile (drawer) modes.
 * 
 * @param {Object} props
 * @param {boolean} props.collapsed - Whether sidebar is collapsed (desktop)
 * @param {Function} props.onToggle - Toggle collapse callback
 * @param {boolean} props.mobileOpen - Whether mobile drawer is open
 * @param {Function} props.onMobileClose - Close mobile drawer callback
 */
export default memo(function Sidebar({ collapsed, onToggle, mobileOpen, onMobileClose }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, isAdmin, isDoctor, logout } = useAuth();
  const [currentClinic, setCurrentClinic] = useState({ name: '', logo: null });
  const navRef = useRef(null);
  const [navCanScroll, setNavCanScroll] = useState(false);
  const [openGroups, setOpenGroups] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sidebar_groups') || '{}'); } catch { return {}; }
  });
  const updateNavScroll = () => {
    const el = navRef.current;
    if (!el) return;
    setNavCanScroll(el.scrollHeight - el.scrollTop - el.clientHeight > 12);
  };
  const plan = useClinicPlan();

  useEffect(() => {
    const fetchClinic = async () => {
      try {
        const clinic = await base44.clinic.getCurrentClinic();
        if (clinic) setCurrentClinic(clinic);
      } catch (err) {
        console.error('Failed to fetch clinic in sidebar:', err);
      }
    };
    fetchClinic();
  }, []);

  const handleLogout = () => {
    if (!window.confirm(t('common.logoutConfirm'))) return;
    logout();
  };
  
  const filteredMenuItems = useMemo(() => {
    let items = getMenuItems(t);
    
    if (!user || user.role === undefined) {
      return items.filter(item => ['/chairside', '/', '/patients', '/appointments'].includes(item.path));
    }

    if (isDoctor || user.role === 'assistant') {
      items = items.filter(item => staffMaySeeNav(user, item.path));
    }

    items = items.filter(item => !isPageBlocked(user, item.path));

    return items.map((item) => ({ ...item, locked: isPathLocked(plan, item.path) }));
  }, [t, isDoctor, user, plan]);

  useEffect(() => {
    updateNavScroll();
    const el = navRef.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(updateNavScroll);
    observer.observe(el);
    return () => observer.disconnect();
  }, [collapsed, filteredMenuItems.length]);

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white lg:bg-[#0C1222]/95 lg:backdrop-blur-2xl border-r border-slate-100 lg:border-white/5 shadow-2xl relative z-20 overflow-hidden">
      {/* Premium High-Definition Logo Section */}
      <div className={cn(
        "flex items-center mb-1 flex-shrink-0 transition-all duration-300",
        collapsed ? "justify-center px-2 py-4" : "px-4 py-4"
      )}>
        <Link to="/" className="outline-none group">
          <ShifoCrmLogo 
            collapsed={collapsed} 
            size={collapsed ? "sm" : "md"} 
            className="transition-transform duration-200 group-hover:scale-[1.02]"
          />
        </Link>
      </div>

      {/* Enhanced Navigation Menu - Excel Spreadsheet Grid Style */}
      <nav ref={navRef} onScroll={updateNavScroll} className="flex-1 overflow-y-auto px-2.5 py-2">
        {!collapsed ? (
          <div className="border border-slate-200 lg:border-slate-700/80 rounded-xl overflow-hidden bg-slate-50 lg:bg-[#091122]/90 shadow-sm divide-y divide-slate-200 lg:divide-slate-700/70">
            <button
              type="button"
              data-testid="sidebar-tezkor"
              onClick={() => { onMobileClose(); openQuickPatient(); }}
              className="flex min-h-11 w-full items-center justify-between px-3.5 text-xs font-bold transition-all duration-150 relative group uppercase tracking-wider select-none text-slate-800 lg:text-slate-100 hover:bg-sky-100/70 lg:hover:bg-cyan-950/40 hover:text-slate-950 lg:hover:text-white"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Zap className="w-4 h-4 flex-shrink-0 text-amber-500 lg:text-amber-300 transition-transform duration-200 group-hover:scale-110" />
                <span className="truncate">{t('navigation.quick', 'Tezkor')}</span>
              </div>
              <span className="text-xs font-bold normal-case tracking-normal px-1.5 py-0.5 rounded-md bg-[#1499AD] text-white shrink-0">{t('common.newBadge')}</span>
            </button>
            {filteredMenuItems.filter((item) => item.group !== 'settings').map((item, index, list) => {
              const Icon = item.icon;
              const active = isActive(item.path);
              const prev = list[index - 1];
              const showGroup = item.group && item.group !== prev?.group;
              const groupOpen = Object.prototype.hasOwnProperty.call(openGroups, item.group)
                ? openGroups[item.group]
                : list.some((row) => row.group === item.group && isActive(row.path));
              if (!groupOpen && !showGroup && !active) return null;
              const groupLabel = t(NAV_GROUPS.find((group) => group.id === item.group)?.labelKey || 'common.main');

              return (
                <div key={item.path}>
                  {showGroup && (
                    <button
                      type="button"
                      className="flex min-h-11 w-full items-center justify-between bg-slate-100/80 px-3.5 text-left text-xs font-bold text-slate-500 lg:bg-slate-900/60 lg:text-slate-400"
                      onClick={() => setOpenGroups((prevGroups) => {
                        const next = { ...prevGroups, [item.group]: !groupOpen };
                        localStorage.setItem('sidebar_groups', JSON.stringify(next));
                        return next;
                      })}
                    >
                      <span>{groupLabel}</span>
                      <ChevronDown className={cn('h-4 w-4 transition-transform', groupOpen ? '' : '-rotate-90')} />
                    </button>
                  )}
                  {(groupOpen || active) && (
                  <Link
                    to={item.path}
                    onClick={() => { onMobileClose(); prefetchModuleData(item.path); }}
                    onMouseEnter={() => prefetchModuleData(item.path)}
                    onFocus={() => prefetchModuleData(item.path)}
                    onTouchStart={() => prefetchModuleData(item.path)}
                    className={cn(
                      'flex min-h-11 items-center justify-between px-3.5 text-xs font-bold transition-all duration-150 relative group uppercase tracking-wider select-none',
                      active
                        ? 'bg-gradient-to-r from-[#1499AD] to-[#0ea5e9] text-white shadow-md z-10 font-black'
                        : 'text-slate-800 lg:text-slate-100 hover:bg-sky-100/70 lg:hover:bg-cyan-950/40 hover:text-slate-950 lg:hover:text-white'
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className={cn(
                        'w-4 h-4 flex-shrink-0 transition-transform duration-200',
                        active ? 'text-white scale-110' : 'text-slate-600 lg:text-slate-200 group-hover:text-[#1499AD] lg:group-hover:text-cyan-300 group-hover:scale-110'
                      )} />
                      <span className="truncate">{item.label}</span>
                    </div>

                    {item.locked ? (
                      <Lock className={cn('w-3.5 h-3.5 shrink-0', active ? 'text-white' : 'text-slate-400')} aria-label={t('common.locked')} />
                    ) : active ? (
                      <div className="w-2 h-2 rounded-full bg-white shrink-0 shadow-xs ml-1 ring-2 ring-cyan-200" />
                    ) : null}
                  </Link>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          /* Collapsed Mode - Grid Cells */
          <div className="space-y-1.5">
            <button
              type="button"
              title={t('navigation.quick')}
              onClick={() => { onMobileClose(); openQuickPatient(); }}
              className="flex min-h-11 w-full items-center justify-center rounded-lg border transition-all duration-150 relative group bg-slate-100 lg:bg-slate-800/90 border-slate-300 lg:border-slate-700 text-amber-500 lg:text-amber-300 hover:border-[#1499AD] hover:bg-[#1499AD]/20"
            >
              <Zap className="w-4 h-4 transition-transform group-hover:scale-110" />
            </button>
            {filteredMenuItems.map((item, index) => {
              const Icon = item.icon;
              const active = isActive(item.path);
              const prev = filteredMenuItems[index - 1];
              const showAdminDivider = item.group && item.group !== 'settings' && item.group !== prev?.group;

              return (
                <div key={item.path} className="space-y-1.5">
                  {showAdminDivider && (
                    <div className="mx-auto my-1 h-px w-6 bg-slate-300 lg:bg-slate-600" aria-hidden />
                  )}
                  <Link
                    to={item.path}
                    title={item.label}
                    onClick={() => { onMobileClose(); prefetchModuleData(item.path); }}
                    onMouseEnter={() => prefetchModuleData(item.path)}
                    onFocus={() => prefetchModuleData(item.path)}
                    onTouchStart={() => prefetchModuleData(item.path)}
                    className={cn(
                      'flex min-h-11 min-w-11 items-center justify-center rounded-lg border transition-all duration-150 relative group',
                      active
                        ? 'bg-gradient-to-r from-[#1499AD] to-[#0ea5e9] text-white border-cyan-300 shadow-md ring-1 ring-cyan-400/40'
                        : 'bg-slate-100 lg:bg-slate-800/90 border-slate-300 lg:border-slate-700 text-slate-700 lg:text-slate-200 hover:border-[#1499AD] hover:bg-[#1499AD]/20 hover:text-white'
                    )}
                  >
                    <Icon className={cn(
                      'w-4 h-4 transition-transform',
                      active ? 'text-white scale-110' : 'group-hover:scale-110'
                    )} />
                    {item.locked ? <Lock className="absolute right-1 top-1 w-2.5 h-2.5 text-slate-400" aria-label={t('common.locked')} /> : null}
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </nav>
      {!collapsed && filteredMenuItems.some((item) => item.path === '/settings') && (
        <div className="px-2.5 pb-2 shrink-0">
          <Link
            to="/settings"
            onClick={() => { onMobileClose(); prefetchModuleData('/settings'); }}
            className={cn(
              'flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-xs font-bold',
              isActive('/settings') ? 'bg-[#1499AD] text-white' : 'text-slate-800 hover:bg-slate-100 lg:text-slate-100 lg:hover:bg-slate-800'
            )}
          >
            <Settings className="h-4 w-4" />
            <span>{t('navigation.settings')}</span>
          </Link>
        </div>
      )}
      {navCanScroll && !collapsed && (
        <div className="pointer-events-none absolute bottom-16 left-0 right-0 h-10 bg-gradient-to-t from-white lg:from-[#0C1222] to-transparent flex items-end justify-center pb-1">
          <span className="text-xs font-bold uppercase tracking-widest text-slate-400">{t('common.more')}</span>
        </div>
      )}

       {/* Premium User Profile Card */}
      <div className={cn("border-t border-slate-200 lg:border-slate-800/80 flex-shrink-0 transition-all duration-300", collapsed ? "p-2" : "p-3")}>
        {!collapsed ? (
          <div className="bg-slate-100 lg:bg-slate-800/80 backdrop-blur-md rounded-2xl p-3 border border-slate-200 lg:border-slate-700/80 flex items-center justify-between group transition-all shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#1499AD] flex items-center justify-center text-white font-black text-xs shadow-md overflow-hidden shrink-0">
                {(user?.avatar_url || user?.photo || user?.avatar || user?.image) ? (
                  <img src={user.avatar_url || user.photo || user.avatar || user.image} alt={user.name} className="w-full h-full object-cover" />
                ) : (
                  displayUserName(user)[0]?.toUpperCase() || 'U'
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-900 lg:text-white truncate tracking-tight leading-none uppercase">{displayUserName(user)}</p>
                <div className="flex items-center gap-1.5 mt-1.5">
                  <span className="text-xs font-bold text-[#1499AD] lg:text-emerald-300 tracking-wider uppercase bg-sky-100 lg:bg-emerald-500/20 px-2 py-0.5 rounded-md border border-sky-200 lg:border-emerald-500/30">
                    {user?.role === 'doctor' ? t('staff.roles.doctor') : user?.role === 'assistant' ? t('staff.roles.assistant') : user?.role === 'receptionist' ? t('staff.roles.receptionist') : t('staff.roles.admin')}
                  </span>
                </div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-600 lg:text-slate-300 hover:text-rose-500 hover:bg-rose-500/20 transition-all active:scale-95 cursor-pointer"
              title={t('common.logout')}
            >
              <LogOut className="w-4.5 h-4.5" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-[#1499AD] flex items-center justify-center text-white font-black text-xs shadow-md overflow-hidden shrink-0" title={displayUserName(user)}>
              {(user?.avatar_url || user?.photo || user?.avatar || user?.image) ? (
                <img src={user.avatar_url || user.photo || user.avatar || user.image} alt={user.name} className="w-full h-full object-cover" />
              ) : (
                displayUserName(user)[0]?.toUpperCase() || 'U'
              )}
            </div>
            <button
              onClick={handleLogout}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-500/20 transition-all active:scale-95 cursor-pointer"
              title={t('common.logout')}
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        )}
        
        <button
          onClick={onToggle}
          className="w-full flex items-center justify-center py-2.5 mt-1.5 text-slate-600 lg:text-slate-300 hover:text-[#1499AD] lg:hover:text-white transition-colors active:scale-95 cursor-pointer"
        >
          {collapsed ? (
            <ChevronRight className="w-5 h-5" />
          ) : (
            <div className="flex items-center gap-2 opacity-80 hover:opacity-100 transition-opacity">
              <ChevronLeft className="w-4 h-4" />
              <span className="text-[11px] font-bold uppercase tracking-wider leading-none">{t('common.close')}</span>
            </div>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <BackClose open={!!mobileOpen} onClose={onMobileClose} />
      {/* Mobile Overlay */}
      {mobileOpen && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm"
          onClick={onMobileClose}
        />
      )}

      {/* Mobile Sidebar (Drawer) */}
      <aside 
        data-mobile-drawer={mobileOpen ? 'open' : 'closed'}
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-72 bg-white transform transition-transform duration-300 ease-in-out lg:hidden',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {renderSidebarContent()}
      </aside>

      {/* Desktop Sidebar */}
      <aside 
        className={cn(
          'hidden lg:flex flex-col bg-[#0C1222] transition-all duration-300 flex-shrink-0 h-screen sticky top-0',
          collapsed ? 'w-16' : 'w-60'
        )}
      >
        {renderSidebarContent()}
      </aside>
    </>
  );
});
