import { useEffect, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import {
  dismissPushPrompt,
  markPushAction,
  pushPromptState,
  recordPushSession,
  shouldShowPushPrompt,
} from '@/lib/pushPrompt';

/**
 * Small dismissible card. It stays hidden on the first screen after login
 * and appears after a few sessions or the first saved change.
 */
export default function NativePushManager() {
  const { isAuthenticated } = useAuth();
  const { pathname } = useLocation();
  const [permission, setPermission] = useState(() => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission));
  const [state, setState] = useState(() => pushPromptState());

  useEffect(() => {
    const sessions = recordPushSession();
    setState((prev) => ({ ...prev, sessions }));
    if (typeof Notification !== 'undefined') setPermission(Notification.permission);
    const onAction = () => {
      markPushAction();
      setState((prev) => ({ ...prev, hasAction: true }));
    };
    window.addEventListener('crm-data-updated', onAction);
    return () => window.removeEventListener('crm-data-updated', onAction);
  }, []);

  const visible = shouldShowPushPrompt({
    isAuthenticated,
    pathname,
    permission,
    sessions: state.sessions,
    hasAction: state.hasAction,
    dismissed: state.dismissed,
  });

  const requestPermission = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
    } catch (error) {
      console.error('Permission request failed:', error);
    }
  };

  if (!visible) return null;

  return (
    <div data-testid="push-prompt-card" className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-700">
        <Bell className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-bold text-slate-800">Eslatmalarni yoqing</p>
        <p className="text-[12px] text-slate-500">Qabullar haqida xabar olish uchun bildirishnomani yoqing.</p>
      </div>
      <button type="button" onClick={requestPermission} className="h-9 shrink-0 rounded-lg bg-slate-900 px-3 text-[12px] font-bold text-white">
        Yoqish
      </button>
      <button
        type="button"
        aria-label="Yopish"
        onClick={() => {
          dismissPushPrompt();
          setState((prev) => ({ ...prev, dismissed: true }));
        }}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export const sendNativeNotification = (title, body, icon) => {
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    new Notification(title, { body, icon: icon || '/icon-192x192.png?v=evrodent' });
    return true;
  }
  return false;
};
