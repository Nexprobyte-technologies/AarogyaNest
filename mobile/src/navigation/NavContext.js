import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { setSubscriptionRequiredHandler } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.js';

const NavContext = createContext(null);
let seq = 0;
const nextKey = (name) => `${name}-${(seq += 1)}`;

export function homeFor(profile) {
  const u = profile?.user;
  if (!u) return 'Landing';
  if (u.role === 'customer') return 'CustomerHome';
  const partnerType = u.partnerType || u.partner_type;
  if (u.role === 'partner' && partnerType === 'vendor') return 'VendorHome';
  if (u.role === 'partner' && partnerType === 'staff') return 'StaffHome';
  return 'Landing';
}

/**
 * Tiny state-based navigation stack. Whenever the signed-in user changes
 * (login, logout, restored session) the stack resets to that role's home.
 */
export function NavProvider({ children }) {
  const { booting, profile, refreshProfile } = useAuth();
  const userId = profile?.user?.id || null;
  const [state, setState] = useState(() => ({
    scope: null,
    stack: [{ key: nextKey('Landing'), name: 'Landing', params: {} }],
  }));

  let active = state;
  if (!booting && state.scope !== userId) {
    active = {
      scope: userId,
      stack: [{ key: nextKey(userId ? homeFor(profile) : 'Landing'), name: userId ? homeFor(profile) : 'Landing', params: {} }],
    };
    setState(active);
  }

  const push = useCallback((name, params = {}) => {
    setState((prev) => ({ ...prev, stack: [...prev.stack, { key: nextKey(name), name, params }] }));
  }, []);

  const replace = useCallback((name, params = {}) => {
    setState((prev) => ({
      ...prev,
      stack: [...prev.stack.slice(0, Math.max(0, prev.stack.length - 1)), { key: nextKey(name), name, params }],
    }));
  }, []);

  const reset = useCallback((name, params = {}) => {
    setState((prev) => ({ ...prev, stack: [{ key: nextKey(name), name, params }] }));
  }, []);

  const goBack = useCallback(() => {
    setState((prev) => ({ ...prev, stack: prev.stack.length > 1 ? prev.stack.slice(0, -1) : prev.stack }));
  }, []);

  const refreshRef = useRef(refreshProfile);
  refreshRef.current = refreshProfile;
  const resetRef = useRef(reset);
  resetRef.current = reset;

  React.useEffect(() => {
    setSubscriptionRequiredHandler(async () => {
      try {
        await refreshRef.current();
      } catch {
        /* ignore */
      }
      resetRef.current('VendorHome');
    });
    return () => setSubscriptionRequiredHandler(null);
  }, []);

  const value = useMemo(
    () => ({
      stack: active.stack,
      current: active.stack[active.stack.length - 1],
      canGoBack: active.stack.length > 1,
      push,
      replace,
      reset,
      goBack,
    }),
    [active.stack, push, replace, reset, goBack],
  );

  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav() {
  const ctx = useContext(NavContext);
  if (!ctx) throw new Error('useNav must be used inside NavProvider');
  return ctx;
}
