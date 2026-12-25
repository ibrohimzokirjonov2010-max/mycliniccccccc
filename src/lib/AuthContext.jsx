import React, { createContext, useState, useContext, useEffect, useCallback, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase, ensureClinicSession } from '@/api/supabaseClient';
import { safeLocalStorage as localStorage } from '@/utils/safeStorage';
import { sanitizeUser } from '@/utils/password';
import { profileFromSession } from '@/lib/authSession';
import { blockAuthPersist } from '@/lib/authGuard';
import { endClinicSession } from '@/lib/logoutSession';
import { persistSessionEnabled, promoteSessionToPersistentStore, REMEMBER_FLAG_KEY } from '@/lib/sessionPersist';
import { applyClinicSession, clearClinicSessionCache, readClinicPlan } from '@/lib/clinicPlan';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser]                   = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAdmin, setIsAdmin]             = useState(false);
  const [isDoctor, setIsDoctor]           = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [token, setToken]                 = useState(null);

  const setAuthData = useCallback((userData) => {
    const safeUser = sanitizeUser(userData);
    setUser(safeUser);
    setIsAuthenticated(true);
    setIsAdmin(safeUser.role === 'admin');
    setIsDoctor(safeUser.role === 'doctor');
    localStorage.removeItem('auth_token');
    localStorage.removeItem('token');
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setIsAuthenticated(false);
    setIsAdmin(false);
    setIsDoctor(false);
    setToken(null);
    clearClinicSessionCache();
    // Await Supabase sign-out, then replace /login. A href to
    // /login?next=/doctor/dashboard let the token survive and sent the doctor back.
    // The design gallery must stay put. A stale session used to send
    // /dev/signup-v3?screen=login to /login and then back.
    const stayOnGallery = window.location.pathname.startsWith('/dev/signup-v3');
    void endClinicSession({
      localStore: window.localStorage,
      sessionStore: window.sessionStorage,
      blockPersist: blockAuthPersist,
      signOut: () => supabase.auth.signOut({ scope: 'local' }),
      replace: stayOnGallery ? undefined : (url) => window.location.replace(url),
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const applyProfile = (profile) => {
      const safeUser = sanitizeUser(profile);
      if (!safeUser?.id) return;
      setUser(safeUser);
      setIsAuthenticated(true);
      setIsAdmin(safeUser.role === 'admin');
      setIsDoctor(safeUser.role === 'doctor');
      localStorage.setItem('user_data', JSON.stringify(safeUser));
      localStorage.setItem('user_id', safeUser.id);
      if (safeUser.role) localStorage.setItem('user_role', safeUser.role);
      if (safeUser.clinic_id) {
        localStorage.setItem('clinic_id', safeUser.clinic_id);
        localStorage.setItem('current_clinic_id', safeUser.clinic_id);
      }
    };

    const initAuth = async () => {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('token');
      try {
        if (typeof window !== 'undefined' && persistSessionEnabled(localStorage.getItem(REMEMBER_FLAG_KEY))) {
          promoteSessionToPersistentStore(window.localStorage, window.sessionStorage);
        }
        if (import.meta.env.DEV && window.localStorage.getItem('dev_mock_auth') === '1') {
          let cached = null;
          try { cached = JSON.parse(localStorage.getItem('user_data') || 'null'); } catch { cached = null; }
          if (cached?.id) {
            applyProfile(cached);
            setToken('dev-mock');
            localStorage.setItem('clinic_plan', localStorage.getItem('clinic_plan') || 'premium');
            setIsLoadingAuth(false);
            return;
          }
        }
        const billingToken = localStorage.getItem('crm_billing_token');
        if (billingToken) {
          let cached = null;
          try { cached = JSON.parse(localStorage.getItem('user_data') || 'null'); } catch { cached = null; }
          if (cached?.id) {
            applyProfile(cached);
            setToken(billingToken);
          }
          return;
        }
        const session = await ensureClinicSession();
        if (!session?.access_token) return;

        let cached = null;
        try { cached = JSON.parse(localStorage.getItem('user_data') || 'null'); } catch { cached = null; }
        if (!cached?.id && localStorage.getItem('user_id')) {
          cached = {
            id: localStorage.getItem('user_id'),
            role: localStorage.getItem('user_role') || 'staff',
            clinic_id: localStorage.getItem('current_clinic_id') || localStorage.getItem('clinic_id') || '',
            name: localStorage.getItem('user_name') || '',
          };
        }
        const profile = profileFromSession(session, cached);
        if (!profile?.id) return;
        if (cancelled) return;
        applyProfile(profile);
        setToken(session.access_token);
        // Keep the loading screen up until the clinic tariff is applied when
        // localStorage has no plan yet. Otherwise PlanRoute treats a missing
        // clinic_plan as basic and shows a paywall on the first paint.
        if (readClinicPlan() !== 'basic' || localStorage.getItem('clinic_plan')) {
          setIsLoadingAuth(false);
        }

        try {
          const knownClinic = profile.clinic_id;
          const [foundUser, firstClinic] = await Promise.all([
            base44.auth.getUserById(profile.id),
            knownClinic ? base44.clinic.getById(knownClinic) : Promise.resolve(null),
          ]);
          if (foundUser && !cancelled) {
            const next = sanitizeUser(foundUser);
            applyProfile({
              ...profile,
              ...next,
              id: profile.id,
              role: next.role || profile.role,
              clinic_id: next.clinic_id || profile.clinic_id,
            });
          }
          const clinicId = foundUser?.clinic_id || knownClinic;
          const clinic = clinicId && clinicId !== knownClinic
            ? await base44.clinic.getById(clinicId)
            : firstClinic;
          if (clinic) applyClinicSession(clinic);
        } catch {
          /* a failed profile refresh must not send a signed-in user back to login */
        }
      } catch {
        if (!cancelled) setIsAuthenticated(false);
      } finally {
        if (!cancelled) setIsLoadingAuth(false);
      }
    };

    initAuth();
    const onExpired = () => logout();
    window.addEventListener('shifo:session-expired', onExpired);
    return () => {
      cancelled = true;
      window.removeEventListener('shifo:session-expired', onExpired);
    };
  }, [logout]);

  // ─── Memoized context value ───────────────────────────────────────────────
  // Critical fix: without useMemo, every AuthProvider render creates a new
  // object reference → all consumers re-render unnecessarily
  const contextValue = useMemo(() => ({
    user,
    token,
    isAuthenticated,
    isAdmin,
    isDoctor,
    isLoadingAuth,
    setAuthData,
    logout,
  }), [user, token, isAuthenticated, isAdmin, isDoctor, isLoadingAuth, setAuthData, logout]);

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

export default AuthContext;
