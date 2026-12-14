import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import {
  UPDATE_READY_ACTION,
  UPDATE_READY_TITLE,
  applyAppUpdate,
  isAppUpdatePending,
  noteRouteChanged,
  subscribeAppUpdate,
} from '@/lib/swUpdate';

const TOAST_ID = 'app-update-ready';

function showUpdateToast() {
  toast(UPDATE_READY_TITLE, {
    id: TOAST_ID,
    duration: Infinity,
    action: {
      label: UPDATE_READY_ACTION,
      onClick: () => applyAppUpdate(),
    },
  });
}

/** Toast plus a route-change idle signal. Does not render anything. */
export default function AppUpdateNotice() {
  const location = useLocation();
  const skipFirst = useRef(true);

  useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false;
      return;
    }
    noteRouteChanged();
  }, [location.pathname, location.search, location.hash]);

  useEffect(() => {
    if (isAppUpdatePending()) showUpdateToast();
    return subscribeAppUpdate(showUpdateToast);
  }, []);

  return null;
}
