import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiError,
  api,
  getToken,
  loadStoredSettings,
  loadToken,
  setToken,
  setUnauthorizedHandler,
} from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [booting, setBooting] = useState(true);
  const [profile, setProfile] = useState(null);
  const profileRef = useRef(null);
  profileRef.current = profile;

  const clearSession = useCallback(async () => {
    await setToken(null);
    setProfile(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
    });
  }, [clearSession]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await loadStoredSettings();
        const token = await loadToken();
        if (token) {
          try {
            const me = await api('/auth/me');
            if (alive) setProfile(me);
          } catch {
            await setToken(null);
          }
        }
      } catch {
        /* ignore boot errors — user can still sign in */
      } finally {
        if (alive) setBooting(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const applySession = useCallback(async (data) => {
    await setToken(data.token);
    const next = { user: data.user, vendor: data.vendor || null, staff: data.staff || null };
    setProfile(next);
    return next;
  }, []);

  const login = useCallback(
    async (identifier, password) => {
      const data = await api('/auth/login', {
        method: 'POST',
        token: null,
        body: { identifier: String(identifier || '').trim(), password: String(password || '') },
      });
      if (data.user?.role === 'admin') {
        api('/auth/logout', { method: 'POST', token: data.token }).catch(() => {});
        throw new ApiError(
          'Admin accounts sign in through the AarogyaNest Admin Web Panel.',
          'ADMIN_WEB_ONLY',
          403,
        );
      }
      return applySession(data);
    },
    [applySession],
  );

  const register = useCallback(
    async (payload) => {
      const data = await api('/auth/register', { method: 'POST', token: null, body: payload });
      if (data.user?.role === 'admin') {
        throw new ApiError('Admin accounts cannot be created from the app.', 'ADMIN_WEB_ONLY', 403);
      }
      return applySession(data);
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    const hadSession = Boolean(getToken());
    if (hadSession) {
      api('/auth/logout', { method: 'POST' }).catch(() => {});
    }
    await clearSession();
  }, [clearSession]);

  const refreshProfile = useCallback(async () => {
    if (!getToken()) return null;
    try {
      const me = await api('/auth/me');
      setProfile(me);
      return me;
    } catch {
      return null;
    }
  }, []);

  const updateProfile = useCallback((patch) => {
    setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const value = useMemo(
    () => ({
      booting,
      profile,
      user: profile?.user || null,
      vendor: profile?.vendor || null,
      staff: profile?.staff || null,
      login,
      register,
      logout,
      refreshProfile,
      updateProfile,
    }),
    [booting, profile, login, register, logout, refreshProfile, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
