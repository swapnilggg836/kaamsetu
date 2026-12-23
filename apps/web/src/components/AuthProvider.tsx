'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ADMIN_ROLES, UserRole } from '@kaamsetu/shared';
import { ApiError, apiFetch } from '@/lib/api';

export interface AuthUserSummary {
  id: string;
  mobileMasked: string;
  role: UserRole;
  status: string;
  preferredLanguage: string;
  mfaEnabled: boolean;
  mfaVerified?: boolean;
  workerProfile: { id: string; displayName: string; profileCompletedAt: string | null } | null;
  ownedBusinesses: Array<{ id: string; name: string; verificationStatus: string }>;
}

interface AuthContextValue {
  token: string | null;
  user: AuthUserSummary | null;
  loading: boolean;
  refreshAuth: () => Promise<AuthUserSummary | null>;
  setSession: (accessToken: string, refreshToken: string) => Promise<AuthUserSummary | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  token: null,
  user: null,
  loading: true,
  refreshAuth: async () => null,
  setSession: async () => null,
  logout: async () => undefined,
});

export function getDashboardPathForRole(role?: string | null, mfaVerified = true): string {
  if (!role) return '/login';
  if ((ADMIN_ROLES as readonly string[]).includes(role)) {
    return mfaVerified ? '/admin' : '/admin/login';
  }
  if (role === UserRole.BUSINESS_OWNER) {
    return '/owner';
  }
  return '/worker';
}

async function syncServerCookie(accessToken: string | null) {
  if (typeof window === 'undefined') return;
  if (accessToken) {
    await fetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessToken }),
    }).catch(() => undefined);
  } else {
    await fetch('/api/session', { method: 'DELETE' }).catch(() => undefined);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const loadUserFromToken = useCallback(async (authToken: string | null, syncCookie = false) => {
    if (!authToken) {
      setToken(null);
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const me = await apiFetch<AuthUserSummary>('/me', { token: authToken });
      if (syncCookie) {
        await syncServerCookie(authToken);
      }
      setToken(authToken);
      setUser(me);
      setLoading(false);
      return me;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.localStorage.removeItem('kaamsetu_access_token');
        window.localStorage.removeItem('kaamsetu_refresh_token');
        await syncServerCookie(null);
        setToken(null);
        setUser(null);
      } else {
        setToken(authToken);
      }
      setLoading(false);
      return null;
    }
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem('kaamsetu_access_token');
    void loadUserFromToken(saved, Boolean(saved));
  }, [loadUserFromToken]);

  const refreshAuth = useCallback(async () => {
    const saved = window.localStorage.getItem('kaamsetu_access_token');
    return loadUserFromToken(saved, true);
  }, [loadUserFromToken]);

  const setSession = useCallback(
    async (accessToken: string, refreshToken: string) => {
      window.localStorage.setItem('kaamsetu_access_token', accessToken);
      window.localStorage.setItem('kaamsetu_refresh_token', refreshToken);
      setLoading(true);
      return loadUserFromToken(accessToken, true);
    },
    [loadUserFromToken],
  );

  const logout = useCallback(async () => {
    const saved = window.localStorage.getItem('kaamsetu_access_token');
    if (saved) {
      await apiFetch('/auth/logout', { method: 'POST', token: saved }).catch(() => undefined);
    }
    window.localStorage.removeItem('kaamsetu_access_token');
    window.localStorage.removeItem('kaamsetu_refresh_token');
    await syncServerCookie(null);
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ token, user, loading, refreshAuth, setSession, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
