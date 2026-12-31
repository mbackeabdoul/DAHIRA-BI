import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { authApi } from '../api/auth.api';
import { ApiError, DAHIRA_SUSPENDED_EVENT } from '../api/httpClient';
import { superAdminApi } from '../api/superAdmin.api';
import type { AuthMeResponse, SuperAdminProfile } from '../api/types';
import { clearAppCaches } from '../lib/cache';
import { queryClient } from '../lib/queryClient';

export type AuthState =
  | { status: 'loading' }
  | { status: 'unauthenticated' }
  | { status: 'dahira_authenticated'; data: AuthMeResponse }
  | { status: 'dahira_suspended' }
  | { status: 'dahira_password_change_required' }
  | { status: 'super_admin_authenticated'; data: SuperAdminProfile }
  | { status: 'super_admin_password_change_required' };

interface AuthContextValue {
  state: AuthState;
  refreshSession: () => Promise<void>;
  setDahiraAuthenticated: (data: AuthMeResponse) => void;
  setDahiraPasswordChangeRequired: () => void;
  setDahiraSuspended: () => void;
  setSuperAdminAuthenticated: (data: SuperAdminProfile) => void;
  setSuperAdminPasswordChangeRequired: () => void;
  logout: (mode: 'dahira' | 'super_admin') => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  const resolveCurrentSession = useCallback(async (signal?: AbortSignal) => {
    try {
      const me = await authApi.getMe(signal);
      if (!signal?.aborted) {
        setState({ status: 'dahira_authenticated', data: me });
      }
      return;
    } catch (err) {
      if (signal?.aborted) return;

      if (err instanceof ApiError) {
        if (err.status === 403 && err.code === 'DAHIRA_SUSPENDED') {
          setState({ status: 'dahira_suspended' });
          return;
        }
        if (err.status === 403 && err.code === 'PASSWORD_CHANGE_REQUIRED') {
          setState({ status: 'dahira_password_change_required' });
          return;
        }
        if (err.status === 403 && err.code === 'FORBIDDEN') {
          try {
            const admin = await superAdminApi.getMe(signal);
            if (!signal?.aborted) {
              setState({ status: 'super_admin_authenticated', data: admin });
            }
            return;
          } catch (adminErr) {
            if (signal?.aborted) return;
            if (
              adminErr instanceof ApiError &&
              adminErr.status === 403 &&
              adminErr.code === 'PASSWORD_CHANGE_REQUIRED'
            ) {
              setState({ status: 'super_admin_password_change_required' });
              return;
            }
          }
        }
      }
      setState({ status: 'unauthenticated' });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void resolveCurrentSession(controller.signal);
    return () => controller.abort();
  }, [resolveCurrentSession]);

  useEffect(() => {
    function handleDahiraSuspended() {
      queryClient.clear();
      setState({ status: 'dahira_suspended' });
    }
    window.addEventListener(DAHIRA_SUSPENDED_EVENT, handleDahiraSuspended);
    return () => window.removeEventListener(DAHIRA_SUSPENDED_EVENT, handleDahiraSuspended);
  }, []);

  const refreshSession = useCallback(() => resolveCurrentSession(), [resolveCurrentSession]);

  const logout = useCallback(async (mode: 'dahira' | 'super_admin') => {
    try {
      if (mode === 'super_admin') {
        await superAdminApi.logout();
      } else {
        await authApi.logoutDahira();
      }
    } catch {
      // Ignore logout network/401 errors
    } finally {
      queryClient.clear();
      await clearAppCaches();
      setState({ status: 'unauthenticated' });
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        state,
        refreshSession,
        setDahiraAuthenticated: (data) => setState({ status: 'dahira_authenticated', data }),
        setDahiraPasswordChangeRequired: () =>
          setState({ status: 'dahira_password_change_required' }),
        setDahiraSuspended: () => setState({ status: 'dahira_suspended' }),
        setSuperAdminAuthenticated: (data) =>
          setState({ status: 'super_admin_authenticated', data }),
        setSuperAdminPasswordChangeRequired: () =>
          setState({ status: 'super_admin_password_change_required' }),
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
