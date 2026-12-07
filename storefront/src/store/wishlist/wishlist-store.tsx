'use client';

import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import type { Product } from '@dclub/types';
import { wishlistService } from '../../services';
import { useSessionStore } from '../session/session-store';

interface WishlistState {
  items: Product[];
  count: number;
  isLoading: boolean;
  isHydrated: boolean;
  isInWishlist(productId: string): boolean;
  toggleWishlist(productId: string, productFallback?: Product): Promise<void>;
  removeItem(productId: string): Promise<void>;
  refreshWishlist(): Promise<void>;
}

const WishlistContext = createContext<WishlistState | undefined>(undefined);
const WISHLIST_IDS_KEY = 'dclub_wishlist_ids';
const LEGACY_WISHLIST_KEY = 'dclub_wishlist_data';

function getLocalWishlistIds(): string[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = localStorage.getItem(WISHLIST_IDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return Array.from(new Set(parsed.filter((id) => typeof id === 'string' && id.trim().length > 0)));
      }
    }

    // Migration from legacy dclub_wishlist_data
    const legacyRaw = localStorage.getItem(LEGACY_WISHLIST_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (Array.isArray(legacy)) {
        const ids = Array.from(new Set(legacy.map((p: any) => p?.id || p?.productId).filter(Boolean))) as string[];
        localStorage.removeItem(LEGACY_WISHLIST_KEY);
        localStorage.setItem(WISHLIST_IDS_KEY, JSON.stringify(ids));
        return ids;
      }
    }

    return [];
  } catch {
    return [];
  }
}

function saveLocalWishlistIds(ids: string[]) {
  if (typeof window === 'undefined') return;

  try {
    const cleanIds = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.trim().length > 0)));
    localStorage.setItem(WISHLIST_IDS_KEY, JSON.stringify(cleanIds));
  } catch {
    // ignore quota issues
  }
}

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading: isSessionLoading } = useSessionStore();
  const [items, setItems] = useState<Product[]>([]);
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const prevAuthRef = useRef<boolean>(false);
  const hydratedRef = useRef<boolean>(false);

  // Initial client hydration for guest IDs
  useEffect(() => {
    hydratedRef.current = true;
    const local = getLocalWishlistIds();
    setItemIds(local);
    setIsHydrated(true);
    if (!isAuthenticated) {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  // Handle Authentication State Changes (Login Merge & Fetch)
  useEffect(() => {
    if (isSessionLoading) return;

    const syncOnAuth = async () => {
      if (isAuthenticated) {
        setIsLoading(true);
        try {
          const guestIds = getLocalWishlistIds();
          let serverWishlist: Product[] = [];

          if (guestIds.length > 0) {
            // Push guest localStorage product IDs to PostgreSQL database
            serverWishlist = await wishlistService.mergeWishlist(guestIds);
            // Clear guest localStorage since items are now merged in the DB
            saveLocalWishlistIds([]);
          } else {
            // Load user's saved wishlist from database
            serverWishlist = await wishlistService.getWishlist();
          }

          setItems(serverWishlist);
          setItemIds(serverWishlist.map((p) => p.id));
        } catch (err) {
          console.error('Failed to sync authenticated wishlist:', err);
        } finally {
          setIsLoading(false);
        }
      } else if (prevAuthRef.current && !isAuthenticated) {
        // User logged out: clear state and read local guest storage
        const local = getLocalWishlistIds();
        setItemIds(local);
        setItems([]);
      }
      prevAuthRef.current = isAuthenticated;
    };

    syncOnAuth();
  }, [isAuthenticated, isSessionLoading]);

  const isInWishlist = useCallback(
    (productId: string) => itemIds.includes(productId),
    [itemIds]
  );

  const toggleWishlist = useCallback(
    async (productId: string, productFallback?: Product) => {
      if (!productId) return;

      const currentlyInWishlist = itemIds.includes(productId);

      if (isAuthenticated) {
        // Optimistic UI update
        const nextIds = currentlyInWishlist
          ? itemIds.filter((id) => id !== productId)
          : [productId, ...itemIds];
        setItemIds(nextIds);

        if (currentlyInWishlist) {
          setItems((prev) => prev.filter((p) => p.id !== productId));
        } else if (productFallback) {
          setItems((prev) => [productFallback, ...prev.filter((p) => p.id !== productId)]);
        }

        try {
          await wishlistService.toggleWishlist(productId);
        } catch (err) {
          console.error('Failed to toggle wishlist in database:', err);
          // Rollback on failure
          setItemIds(itemIds);
        }
      } else {
        // Guest mode: update only product IDs in localStorage
        const nextIds = currentlyInWishlist
          ? itemIds.filter((id) => id !== productId)
          : [productId, ...itemIds];

        setItemIds(nextIds);
        saveLocalWishlistIds(nextIds);

        if (currentlyInWishlist) {
          setItems((prev) => prev.filter((p) => p.id !== productId));
        } else if (productFallback) {
          setItems((prev) => [productFallback, ...prev.filter((p) => p.id !== productId)]);
        }
      }
    },
    [isAuthenticated, itemIds]
  );

  const removeItem = useCallback(
    async (productId: string) => {
      if (!productId) return;

      const nextIds = itemIds.filter((id) => id !== productId);
      setItemIds(nextIds);
      setItems((prev) => prev.filter((p) => p.id !== productId));

      if (isAuthenticated) {
        try {
          await wishlistService.removeItem(productId);
        } catch (err) {
          console.error('Failed to remove wishlist item in database:', err);
        }
      } else {
        saveLocalWishlistIds(nextIds);
      }
    },
    [isAuthenticated, itemIds]
  );

  const refreshWishlist = useCallback(async () => {
    setIsLoading(true);
    try {
      if (isAuthenticated) {
        const dbItems = await wishlistService.getWishlist();
        setItems(dbItems);
        setItemIds(dbItems.map((p) => p.id));
      } else {
        const localIds = getLocalWishlistIds();
        setItemIds(localIds);
        if (localIds.length > 0) {
          // Fetch live product details from DB for guest IDs
          const guestProducts = await wishlistService.getGuestWishlist(localIds);
          setItems(guestProducts);
        } else {
          setItems([]);
        }
      }
    } catch (err) {
      console.error('Failed to refresh wishlist:', err);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  const value = useMemo(
    () => ({
      items,
      count: itemIds.length,
      isLoading,
      isHydrated,
      isInWishlist,
      toggleWishlist,
      removeItem,
      refreshWishlist,
    }),
    [isHydrated, isInWishlist, isLoading, itemIds.length, items, refreshWishlist, removeItem, toggleWishlist]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlistStore() {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error('useWishlistStore must be used within WishlistProvider');
  }
  return context;
}
