import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { authApi } from '../api/index.js';
import { setAccessToken, getAccessToken, toApiError } from '../api/client.js';

/**
 * AuthContext — the single source of truth for "who is signed in".
 *
 * Security model:
 *  - the access token never touches localStorage; it lives in this context
 *  - on boot we silently call /auth/refresh (httpOnly cookie) to restore
 *  - `booting` stays true until that settles, so protected routes never flash
 */
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [verificationNotice, setVerificationNotice] = useState(null);
  const refreshTimer = useRef(null);

  const scheduleSilentRefresh = useCallback((expiresIn) => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    // Refresh a minute before the token dies (minimum 30s).
    const ms = Math.max((Number(expiresIn) || 900) * 1000 - 60_000, 30_000);
    refreshTimer.current = setTimeout(async () => {
      try {
        const data = await authApi.refresh();
        setAccessToken(data.accessToken);
        setUser(data.user);
        scheduleSilentRefresh(data.expiresIn);
      } catch {
        setUser(null);
        setAccessToken(null);
      }
    }, ms);
  }, []);

  // ── Boot: restore the session from the refresh cookie ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await authApi.refresh();
        if (cancelled) return;
        setAccessToken(data.accessToken);
        setUser(data.user);
        scheduleSilentRefresh(data.expiresIn);
      } catch {
        if (!cancelled) {
          setAccessToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [scheduleSilentRefresh]);

  // ── React to a failed silent refresh anywhere in the app ──
  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setAccessToken(null);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
    window.addEventListener('dearspark:session-expired', onExpired);
    return () => window.removeEventListener('dearspark:session-expired', onExpired);
  }, []);

  const login = useCallback(
    async (payload) => {
      const data = await authApi.login(payload);
      setAccessToken(data.accessToken);
      setUser(data.user);
      scheduleSilentRefresh(data.expiresIn);
      return data.user;
    },
    [scheduleSilentRefresh],
  );

  const register = useCallback(async (payload) => authApi.register(payload), []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setAccessToken(null);
      setUser(null);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      window.dispatchEvent(new CustomEvent('dearspark:logout'));
    }
  }, []);

  /** Merge partial user data (profile edits, password change, verification). */
  const updateUser = useCallback((patch) => {
    setUser((prev) => (prev ? { ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) } : prev));
  }, []);

  const value = useMemo(
    () => ({
      user,
      booting,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'ADMIN',
      isVerified: Boolean(user?.isEmailVerified),
      login,
      register,
      logout,
      updateUser,
      verificationNotice,
      setVerificationNotice,
      toApiError,
    }),
    [user, booting, login, register, logout, updateUser, verificationNotice],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export default AuthContext;
