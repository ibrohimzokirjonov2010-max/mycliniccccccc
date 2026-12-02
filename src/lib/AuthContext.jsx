import React, { createContext, useState, useContext, useEffect, useCallback, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { clearServerSession, supabase } from '@/api/supabaseClient';
import { safeLocalStorage as localStorage } from '@/utils/safeStorage';
import { sanitizeUser } from '@/utils/password';
import { applyClinicSession, clearClinicSessionCache } from '@/lib/clinicPlan';
import { effectiveRole } from '@/lib/staffRole';
import { clearBrowserStorage } from '@/lib/sessionReset';
import { queryClientInstance } from '@/lib/query-client';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser]                   = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAdmin, setIsAdmin]             = useState(false);
  const [isDoctor, setIsDoctor]           = useState(false);
  const [isReceptionist, setIsReceptionist] = useState(false);
  const [isViewer, setIsViewer]           = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [token, setToken]                 = useState(null);

  const setAuthData = useCallback((userData) => {
    const safeUser = sanitizeUser(userData);
    setUser(safeUser);
    setIsAuthenticated(true);
    const role = effectiveRole(safeUser);
    setIsAdmin(role === 'admin');
    setIsDoctor(role === 'doctor');
    setIsReceptionist(role === 'receptionist');
    setIsViewer(role === 'viewer');
    localStorage.removeItem('auth_token');
    localStorage.removeItem('token');
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setIsAuthenticated(false);
    setIsAdmin(false);
    setIsDoctor(false);
    setIsReceptionist(false);
    setIsViewer(false);
    setToken(null);

    clearBrowserStorage(localStorage);
    try { clearBrowserStorage(sessionStorage); } catch { /* ignore */ }
    try { queryClientInstance.clear(); } catch { /* ignore */ }
    clearClinicSessionCache();
    clearServerSession();

    window.location.href = '/login';
  }, []);

  useEffect(() => {
    const initAuth = async () => {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('token');
      try {
        const [{ data: userResult, error }, { data: sessionData }] = await Promise.all([
          supabase.auth.getUser(),
          supabase.auth.getSession(),
        ]);
        const meta = userResult?.user?.app_metadata || {};
        const userId = meta.crm_user_id || localStorage.getItem('user_id');
        if (error || !userResult?.user || !userId) {
          setIsLoadingAuth(false);
          return;
        }
        setToken(sessionData?.session?.access_token || null);
        const clinicHint = localStorage.getItem('current_clinic_id') || localStorage.getItem('clinic_id') || '';
        const [foundUser, hintedClinic] = await Promise.all([
          base44.auth.getUserById(userId),
          clinicHint ? base44.clinic.getById(clinicHint) : Promise.resolve(null),
        ]);
        if (!foundUser) {
          setIsLoadingAuth(false);
          return;
        }
        const safeUser = sanitizeUser(foundUser);
        setUser(safeUser);
        localStorage.setItem('user_data', JSON.stringify(safeUser));
        localStorage.setItem('user_id', safeUser.id);
        setIsAuthenticated(true);
        const role = effectiveRole(safeUser);
        setIsAdmin(role === 'admin');
        setIsDoctor(role === 'doctor');
        setIsReceptionist(role === 'receptionist');
        setIsViewer(role === 'viewer');
        const clinic = hintedClinic && hintedClinic.id === foundUser.clinic_id
          ? hintedClinic
          : await base44.clinic.getById(foundUser.clinic_id);
        if (clinic) applyClinicSession(clinic);
      } catch {
        setIsAuthenticated(false);
      } finally {
        setIsLoadingAuth(false);
      }
    };

    initAuth();
  }, []);

  // ─── Memoized context value ───────────────────────────────────────────────
  // Critical fix: without useMemo, every AuthProvider render creates a new
  // object reference → all consumers re-render unnecessarily
  const contextValue = useMemo(() => ({
    user,
    token,
    isAuthenticated,
    isAdmin,
    isDoctor,
    isReceptionist,
    isViewer,
    isLoadingAuth,
    setAuthData,
    logout,
  }), [user, token, isAuthenticated, isAdmin, isDoctor, isReceptionist, isViewer, isLoadingAuth, setAuthData, logout]);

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
