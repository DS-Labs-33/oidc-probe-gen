'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type { User, Address, UpdateProfileRequestDto } from '@dclub/types';
import { authService, addressService } from '../../services';
import {
  ACCESS_TOKEN_STORAGE_KEY,
  USER_SNAPSHOT_STORAGE_KEY,
  SESSION_HINT_COOKIE_NAME,
  SESSION_UPDATED_EVENT,
  SESSION_EXPIRED_EVENT,
  clearStoredSessionArtifacts,
  refreshSessionSingleFlight,
} from '../../api';

interface SessionContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  sendOtp: (phone: string) => Promise<{ phone: string; message: string; devOtp?: string }>;
  resendOtp: (phone: string) => Promise<{ phone: string; message: string; devOtp?: string }>;
  verifyOtp: (phone: string, token: string) => Promise<User>;
  updateProfile: (data: UpdateProfileRequestDto) => Promise<User>;
  addAddress: (address: Omit<Address, 'id'>) => Promise<Address>;
  updateAddress: (id: string, address: Partial<Address>) => Promise<Address>;
  deleteAddress: (id: string) => Promise<User>;
  setDefaultAddress: (id: string) => Promise<User>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionContextType | undefined>(undefined);

function hasSessionHintCookie(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie.split(';').some((part) => part.trim().startsWith(`${SESSION_HINT_COOKIE_NAME}=1`));
}

function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const token = localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    return token && token !== 'null' && token !== 'undefined' ? token : null;
  } catch {
    return null;
  }
}

function getStoredUserSnapshot(): User | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(USER_SNAPSHOT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && parsed.id ? (parsed as User) : null;
  } catch {
    return null;
  }
}

function saveSessionState(user: User, accessToken?: string) {
  if (typeof window === 'undefined') return;
  try {
    if (accessToken) {
      localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, accessToken);
    }
    localStorage.setItem(USER_SNAPSHOT_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage quota issues
  }
}

function parseJwtExpiryMs(token: string | null): number | null {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    const payload = JSON.parse(json) as { exp?: number };
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const refreshTimerRef = useRef<number | null>(null);
  const userRef = useRef<User | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const scheduleProactiveRefresh = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }

    const token = getStoredToken();
    const expMs = parseJwtExpiryMs(token);
    if (!expMs) return;

    // Refresh 5 minutes before access token expires; minimum 30s delay to avoid tight loops.
    const refreshInMs = Math.max(30_000, expMs - Date.now() - 5 * 60_000);
    refreshTimerRef.current = window.setTimeout(() => {
      void refreshSessionSingleFlight();
    }, refreshInMs);
  }, []);

  const verifyOrRecoverSession = useCallback(async () => {
    const token = getStoredToken();
    const hasHint = hasSessionHintCookie();

    if (!token && !hasHint) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    // Hydrate verified snapshot immediately while verifying/refreshing against backend
    const snapshot = getStoredUserSnapshot();
    if (snapshot) {
      setUser((prev) => prev ?? snapshot);
    }

    try {
      const currentUser = token
        ? await authService.getCurrentUser()
        : await authService.refreshSession();

      if (currentUser) {
        saveSessionState(currentUser);
        setUser(currentUser);
        scheduleProactiveRefresh();
      } else {
        clearStoredSessionArtifacts();
        setUser(null);
      }
    } catch {
      // Transient backend/network failure: keep cached session intact instead of logging user out.
      if (snapshot) {
        setUser((prev) => prev ?? snapshot);
      }
    } finally {
      setIsLoading(false);
    }
  }, [scheduleProactiveRefresh]);

  // Initialize session on client mount
  useEffect(() => {
    void verifyOrRecoverSession();

    const handleSessionUpdated = (event: Event) => {
      const updatedUser = (event as CustomEvent<User>).detail;
      if (updatedUser && updatedUser.id) {
        setUser(updatedUser);
      }
      scheduleProactiveRefresh();
    };

    const handleSessionExpired = () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      setUser(null);
    };

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== ACCESS_TOKEN_STORAGE_KEY && event.key !== USER_SNAPSHOT_STORAGE_KEY) {
        return;
      }
      const nextToken = getStoredToken();
      const nextSnapshot = getStoredUserSnapshot();
      if (!nextToken && !hasSessionHintCookie()) {
        handleSessionExpired();
      } else if (nextSnapshot) {
        setUser(nextSnapshot);
        scheduleProactiveRefresh();
      } else {
        void verifyOrRecoverSession();
      }
    };

    const handleForegroundRecovery = () => {
      if (document.visibilityState === 'hidden') return;
      const token = getStoredToken();
      const hasHint = hasSessionHintCookie();
      if (!token && !hasHint) return;

      const expMs = parseJwtExpiryMs(token);
      // Proactively refresh if token is missing, expired, or within 5 minutes of expiry
      if (!expMs || expMs - Date.now() < 5 * 60_000) {
        void refreshSessionSingleFlight();
      } else if (!userRef.current) {
        void verifyOrRecoverSession();
      }
    };

    window.addEventListener(SESSION_UPDATED_EVENT, handleSessionUpdated);
    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('online', handleForegroundRecovery);
    document.addEventListener('visibilitychange', handleForegroundRecovery);

    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
      window.removeEventListener(SESSION_UPDATED_EVENT, handleSessionUpdated);
      window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('online', handleForegroundRecovery);
      document.removeEventListener('visibilitychange', handleForegroundRecovery);
    };
  }, [scheduleProactiveRefresh, verifyOrRecoverSession]);

  const sendOtp = useCallback(async (phone: string) => {
    return await authService.sendOtp(phone);
  }, []);

  const resendOtp = useCallback(async (phone: string) => {
    return await authService.resendOtp(phone);
  }, []);

  const verifyOtp = useCallback(async (phone: string, token: string) => {
    const data = await authService.verifyOtp(phone, token);
    saveSessionState(data.user, data.accessToken);
    setUser(data.user);
    scheduleProactiveRefresh();
    return data.user;
  }, [scheduleProactiveRefresh]);

  const updateProfile = useCallback(async (data: UpdateProfileRequestDto) => {
    const updated = await authService.updateProfile(data);
    saveSessionState(updated);
    setUser(updated);
    return updated;
  }, []);

  const refreshProfileAfterAddressChange = useCallback(async () => {
    try {
      const refreshed = await authService.getCurrentUser();
      if (refreshed) {
        saveSessionState(refreshed);
        setUser(refreshed);
        return refreshed;
      }
    } catch {
      // Transient refresh error should not log out or crash
    }
    return user;
  }, [user]);

  const addAddress = useCallback(async (newAddr: Omit<Address, 'id'>) => {
    const created = await addressService.create(newAddr);
    await refreshProfileAfterAddressChange();
    return created;
  }, [refreshProfileAfterAddressChange]);

  const updateAddress = useCallback(async (id: string, partial: Partial<Address>) => {
    const updated = await addressService.update(id, partial);
    await refreshProfileAfterAddressChange();
    return updated;
  }, [refreshProfileAfterAddressChange]);

  const deleteAddress = useCallback(async (id: string) => {
    await addressService.delete(id);
    const refreshed = await refreshProfileAfterAddressChange();
    return refreshed!;
  }, [refreshProfileAfterAddressChange]);

  const setDefaultAddress = useCallback(async (id: string) => {
    await addressService.setDefault(id);
    const refreshed = await refreshProfileAfterAddressChange();
    return refreshed!;
  }, [refreshProfileAfterAddressChange]);

  const logout = useCallback(async () => {
    if (typeof window !== 'undefined' && refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
    await authService.logout();
    clearStoredSessionArtifacts();
    setUser(null);
  }, []);

  const value: SessionContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    sendOtp,
    resendOtp,
    verifyOtp,
    updateProfile,
    addAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
    logout,
  };

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSessionStore() {
  const context = useContext(SessionContext);

  if (!context) {
    throw new Error('useSessionStore must be used within SessionProvider');
  }

  return context;
}
