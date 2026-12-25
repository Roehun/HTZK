import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/auth';
import {
  AdminProfile,
  clearSession,
  getCachedProfile,
  getToken,
  setCachedProfile,
  setToken,
} from '../api/client';

interface AuthContextValue {
  admin: AdminProfile | null;
  loading: boolean;
  isSuperAdmin: boolean;
  hasAnyRole: (roles: string[]) => boolean;
  login: (account: string, password: string) => Promise<AdminProfile>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<AdminProfile | null>(() => (getToken() ? getCachedProfile() : null));
  const [loading, setLoading] = useState<boolean>(() => Boolean(getToken()));

  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    authApi
      .profile()
      .then((profile) => {
        if (cancelled) {
          return;
        }
        setAdmin(profile);
        setCachedProfile(profile);
      })
      .catch(() => {
        if (!cancelled) {
          setAdmin(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (account: string, password: string) => {
    const result = await authApi.login({ account, password });
    setToken(result.token);
    setCachedProfile(result.admin);
    setAdmin(result.admin);
    setLoading(false);
    return result.admin;
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setAdmin(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const profile = await authApi.profile();
    setAdmin(profile);
    setCachedProfile(profile);
  }, []);

  const isSuperAdmin = admin?.roles.includes('SYSTEM_ADMIN') ?? false;

  const hasAnyRole = useCallback(
    (roles: string[]) => {
      if (!admin) {
        return false;
      }
      return admin.roles.includes('SYSTEM_ADMIN') || roles.some((role) => admin.roles.includes(role));
    },
    [admin],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ admin, loading, isSuperAdmin, hasAnyRole, login, logout, refreshProfile }),
    [admin, loading, isSuperAdmin, hasAnyRole, login, logout, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth 必须在 AuthProvider 内使用');
  }
  return ctx;
}