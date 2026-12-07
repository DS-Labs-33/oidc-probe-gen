'use client';

import React from 'react';
import {
  CartProvider,
  ConfigurationProvider,
  NotificationProvider,
  SearchProvider,
  SessionProvider,
  ThemeProvider,
  WishlistProvider,
} from '../store';

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <SessionProvider>
        <ConfigurationProvider>
          <NotificationProvider>
            <SearchProvider>
              <CartProvider>
                <WishlistProvider>{children}</WishlistProvider>
              </CartProvider>
            </SearchProvider>
          </NotificationProvider>
        </ConfigurationProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}
