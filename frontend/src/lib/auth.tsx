import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { User, UserRole } from '../types';
import {
  apiFetch,
  clearToken,
  getToken,
  IS_STATIC_DEMO,
  setToken,
  USER_KEYS,
} from './api';

function buildDemoUser(role: UserRole, identifier?: string): User {
  if (role === 'worker') {
    return {
      id: 2,
      full_name: 'Ravi Kumar (Demo)',
      email: identifier && identifier.includes('@') ? identifier : 'ravi@workon.ai',
      mobile: '9123456780',
      phone: '9123456780',
      role: 'worker',
      is_verified: true,
      verification_status: 'approved',
      is_online: true,
      rating: 4.88,
      wallet_balance: 2150,
    } as User;
  }
  return {
    id: 1,
    full_name: 'Rahul Sharma (Demo)',
    email: identifier && identifier.includes('@') ? identifier : 'rahul@workon.ai',
    mobile: '9876543210',
    phone: '9876543210',
    role: 'customer',
    is_verified: true,
    wallet_balance: 1250,
  } as User;
}

interface PortalSession {
  user: User | null;
  token: string | null;
}

interface AuthContextValue {
  sessions: Record<UserRole, PortalSession>;
  loading: Record<UserRole, boolean>;
  login: (role: UserRole, identifier: string, password: string) => Promise<User>;
  loginWithOtp: (role: UserRole, mobile: string, otp: string) => Promise<User>;
  register: (role: UserRole, payload: Record<string, unknown> | FormData) => Promise<User>;
  logout: (role: UserRole) => void;
  refreshUser: (role: UserRole) => Promise<User | null>;
  getSession: (role: UserRole) => PortalSession;
  setSessionDirect: (role: UserRole, token: string, user: User, refreshToken?: string) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readStoredUser(role: UserRole): User | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(USER_KEYS[role]);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

function saveStoredUser(role: UserRole, user: User | null) {
  if (typeof window === 'undefined') return;
  if (user) {
    window.localStorage.setItem(USER_KEYS[role], JSON.stringify(user));
  } else {
    window.localStorage.removeItem(USER_KEYS[role]);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [sessions, setSessions] = useState<Record<UserRole, PortalSession>>(() => ({
    customer: { token: getToken('customer'), user: readStoredUser('customer') },
    worker: { token: getToken('worker'), user: readStoredUser('worker') },
    admin: { token: getToken('admin'), user: readStoredUser('admin') },
  }));

  const [loading, setLoading] = useState<Record<UserRole, boolean>>({
    customer: false,
    worker: false,
    admin: false,
  });

  const setSessionDirect = useCallback(
    (role: UserRole, token: string, user: User, refreshToken?: string) => {
      setToken(role, token, refreshToken);
      saveStoredUser(role, user);
      setSessions((prev) => ({ ...prev, [role]: { token, user } }));
    },
    []
  );

  const logout = useCallback((role: UserRole) => {
    clearToken(role);
    saveStoredUser(role, null);
    setSessions((prev) => ({ ...prev, [role]: { token: null, user: null } }));
  }, []);

  const refreshUser = useCallback(
    async (role: UserRole): Promise<User | null> => {
      const token = getToken(role);
      if (!token) return null;
      setLoading((prev) => ({ ...prev, [role]: true }));
      try {
        const data = await apiFetch<User & { user?: User }>('/api/auth/me', {
          method: 'GET',
          role,
        });
        const userObj = (data && 'user' in data && data.user ? data.user : data) as User;
        if (userObj && userObj.role === role) {
          saveStoredUser(role, userObj);
          setSessions((prev) => ({ ...prev, [role]: { token, user: userObj } }));
          return userObj;
        }
        return userObj;
      } catch {
        // Keep stored session silently if network unreachable; clear only on explicit 401
        return readStoredUser(role);
      } finally {
        setLoading((prev) => ({ ...prev, [role]: false }));
      }
    },
    []
  );

  useEffect(() => {
    (['customer', 'worker', 'admin'] as UserRole[]).forEach((role) => {
      if (getToken(role)) {
        void refreshUser(role);
      }
    });
  }, [refreshUser]);

  const login = useCallback(
    async (role: UserRole, identifier: string, password: string): Promise<User> => {
      if (IS_STATIC_DEMO) {
        const userObj = buildDemoUser(role, identifier);
        setSessionDirect(role, `demo-token-${role}`, userObj);
        return userObj;
      }
      setLoading((prev) => ({ ...prev, [role]: true }));
      try {
        const endpoint = `/api/auth/${role}/login`;
        const isEmail = identifier.includes('@');
        const payload =
          role === 'admin'
            ? { email: identifier, password }
            : isEmail
              ? { email: identifier, password }
              : { mobile: identifier, email: identifier, password };

        const data = await apiFetch<{
          access_token: string;
          refresh_token?: string;
          user: User;
        }>(endpoint, {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify(payload),
        });

        setSessionDirect(role, data.access_token, data.user, data.refresh_token);
        return data.user;
      } finally {
        setLoading((prev) => ({ ...prev, [role]: false }));
      }
    },
    [setSessionDirect]
  );

  const loginWithOtp = useCallback(
    async (role: UserRole, identifier: string, otp: string): Promise<User> => {
      if (IS_STATIC_DEMO) {
        if (otp.trim().length < 4) throw new Error('Enter a valid 6-digit OTP (use 123456).');
        const userObj = buildDemoUser(role, identifier);
        setSessionDirect(role, `demo-token-${role}`, userObj);
        return userObj;
      }
      setLoading((prev) => ({ ...prev, [role]: true }));
      try {
        const clean = identifier.trim();
        const isEmail = clean.includes('@');
        const data = await apiFetch<{
          access_token: string;
          refresh_token?: string;
          user: User;
        }>(`/api/auth/${role}/verify-otp`, {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({
            identifier: clean,
            phone: isEmail ? undefined : clean,
            email: isEmail ? clean : undefined,
            otp: otp.trim(),
          }),
        });
        setSessionDirect(role, data.access_token, data.user, data.refresh_token);
        return data.user;
      } finally {
        setLoading((prev) => ({ ...prev, [role]: false }));
      }
    },
    [setSessionDirect]
  );

  const register = useCallback(
    async (role: UserRole, payload: Record<string, unknown> | FormData): Promise<User> => {
      if (IS_STATIC_DEMO) {
        const email = !(payload instanceof FormData) ? String(payload.email || '') : undefined;
        const userObj = buildDemoUser(role, email);
        if (!(payload instanceof FormData) && payload.full_name) {
          userObj.full_name = String(payload.full_name);
        }
        setSessionDirect(role, `demo-token-${role}`, userObj);
        return userObj;
      }
      setLoading((prev) => ({ ...prev, [role]: true }));
      try {
        const isForm = payload instanceof FormData;
        const data = await apiFetch<{
          access_token: string;
          refresh_token?: string;
          user: User;
        }>(`/api/auth/${role}/register`, {
          method: 'POST',
          skipAuth: true,
          body: isForm ? payload : JSON.stringify(payload),
        });
        setSessionDirect(role, data.access_token, data.user, data.refresh_token);
        return data.user;
      } finally {
        setLoading((prev) => ({ ...prev, [role]: false }));
      }
    },
    [setSessionDirect]
  );

  const getSession = useCallback(
    (role: UserRole) => sessions[role],
    [sessions]
  );

  return (
    <AuthContext.Provider
      value={{
        sessions,
        loading,
        login,
        loginWithOtp,
        register,
        logout,
        refreshUser,
        getSession,
        setSessionDirect,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(role: UserRole = 'customer') {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  const session = ctx.sessions[role];
  return {
    user: session.user,
    token: session.token,
    isAuthenticated: Boolean(session.token && session.user),
    loading: ctx.loading[role],
    login: (identifier: string, password: string) => ctx.login(role, identifier, password),
    loginWithOtp: (mobile: string, otp: string) => ctx.loginWithOtp(role, mobile, otp),
    register: (payload: Record<string, unknown> | FormData) => ctx.register(role, payload),
    logout: () => ctx.logout(role),
    refreshUser: () => ctx.refreshUser(role),
    setSessionDirect: (token: string, user: User, refreshToken?: string) =>
      ctx.setSessionDirect(role, token, user, refreshToken),
    allSessions: ctx.sessions,
  };
}
