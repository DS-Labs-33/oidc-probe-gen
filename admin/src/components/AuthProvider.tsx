'use client';

import React, { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { apiClient } from '../api';
import { getAdminToken, onAuthStateChange, clearAdminSession } from '../api/auth';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const token = getAdminToken();

    if (!token) {
      if (pathname !== '/login') {
        router.replace('/login');
      }
      return;
    }

    if (pathname === '/login') {
      router.replace('/');
      return;
    }

    // Non-blocking background session verification
    apiClient
      .get('/admin/me')
      .catch(() => {
        clearAdminSession();
        if (pathname !== '/login') {
          router.replace('/login');
        }
      });

    const unsubscribe = onAuthStateChange((isLoggedIn) => {
      if (!isLoggedIn && pathname !== '/login') {
        router.replace('/login');
      } else if (isLoggedIn && pathname === '/login') {
        router.replace('/');
      }
    });

    return () => {
      unsubscribe();
    };
  }, [pathname, router]);

  return <>{children}</>;
}
