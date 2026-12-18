import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore } from './api.js';
import { useToast } from './components/Toast.jsx';

const AuthContext = createContext(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/**
 * Keeps the admin session alive across reloads:
 * the JWT lives in localStorage and is re-validated with GET /api/auth/me.
 */
export function AuthProvider({ children }) {
  const { push } = useToast();
  const [profile, setProfile] = useState(null);
  const [booting, setBooting] = useState(() => Boolean(tokenStore.get()));

  useEffect(() => {
    let alive = true;
    const token = tokenStore.get();
    if (!token) {
      setBooting(false);
      return undefined;
    }
    api('/auth/me')
      .then((data) => {
        if (!alive) return;
        if (data?.user?.role === 'admin') {
          setProfile(data);
        } else {
          tokenStore.set(null);
          setProfile(null);
        }
      })
      .catch(() => {
        if (!alive) return;
        tokenStore.set(null);
        setProfile(null);
      })
      .finally(() => {
        if (alive) setBooting(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      if (!tokenStore.get()) return;
      tokenStore.set(null);
      setProfile(null);
      push('Your session expired. Please sign in again.', 'error');
    };
    window.addEventListener('aarogyanest:unauthorized', onUnauthorized);
    return () => window.removeEventListener('aarogyanest:unauthorized', onUnauthorized);
  }, [push]);

  const login = useCallback(async (identifier, password) => {
    const data = await api('/auth/login', {
      method: 'POST',
      body: { identifier, password },
      token: null,
    });
    if (data?.user?.role !== 'admin') {
      throw new Error('This account is not an admin account. Customers and partners should use the AarogyaNest mobile app.');
    }
    tokenStore.set(data.token);
    setProfile(data);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      /* stateless logout */
    }
    tokenStore.set(null);
    setProfile(null);
  }, []);

  const value = useMemo(() => ({ profile, booting, login, logout }), [profile, booting, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
