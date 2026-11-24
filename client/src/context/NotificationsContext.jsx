import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { notificationsApi } from '../api/index.js';
import { useAuth } from './AuthContext.jsx';

/**
 * NotificationsContext — the bell in the app shell.
 * Polls politely (every 60s, only while signed in and the tab is visible)
 * and exposes unread count + actions.
 */
const NotificationsContext = createContext(null);

const POLL_MS = 60_000;

export function NotificationsProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const timer = useRef(null);

  const fetchAll = useCallback(async () => {
    if (!isAuthenticated) return null;
    try {
      const data = await notificationsApi.list({ limit: 20 });
      setItems(data.items || []);
      setUnread(data.unread || 0);
      return data;
    } catch {
      return null;
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setItems([]);
      setUnread(0);
      return undefined;
    }
    fetchAll();
    const tick = () => {
      if (document.visibilityState === 'visible') fetchAll();
    };
    timer.current = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer.current);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [isAuthenticated, fetchAll]);

  const markRead = useCallback(
    async (id) => {
      setItems((list) => list.map((n) => (n.id === id ? { ...n, read: true } : n)));
      setUnread((n) => Math.max(0, n - 1));
      try {
        await notificationsApi.markRead(id);
      } catch {
        fetchAll();
      }
    },
    [fetchAll],
  );

  const markAllRead = useCallback(async () => {
    setItems((list) => list.map((n) => ({ ...n, read: true })));
    setUnread(0);
    try {
      await notificationsApi.markAllRead();
    } catch {
      fetchAll();
    }
  }, [fetchAll]);

  const value = useMemo(
    () => ({
      items,
      unread,
      loading,
      open,
      setOpen,
      refresh: fetchAll,
      markRead,
      markAllRead,
    }),
    [items, unread, loading, open, fetchAll, markRead, markAllRead],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications() {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications must be used inside <NotificationsProvider>');
  return ctx;
}

export default NotificationsContext;
