'use client';

import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import type { AddToCartDto, AppliedCoupon, CartData, CartItem, PaymentSummary } from '@dclub/types';
import { checkoutService, cartService } from '../../services';

interface CartState {
  items: CartItem[];
  summary: PaymentSummary;
  appliedCoupon: AppliedCoupon | null;
  count: number;
  isLoading: boolean;
  isHydrated: boolean;
  isSyncing: boolean;
  syncMessages: string[];
  hasUnavailableItems: boolean;
  addItem(dto: AddToCartDto, productFallback?: any): void;
  updateQuantity(itemId: string, quantity: number): void;
  removeItem(itemId: string): void;
  removeProduct(productId: string): void;
  clearCart(): Promise<void>;
  applyCoupon(code: string): Promise<void>;
  removeCoupon(): Promise<void>;
  refreshCart(): Promise<void>;
  syncCart(): Promise<{ hasChanges: boolean; messages: string[]; hasUnavailableItems: boolean }>;
  dismissSyncMessages(): void;
}

const defaultSummary: PaymentSummary = {
  subtotal: 0,
  discount: 0,
  tax: 0,
  shipping: 0,
  total: 0,
  currency: 'INR',
};

const CART_STORAGE_KEY = 'dclub_cart_data';

function computeSummary(items: CartItem[], coupon: AppliedCoupon | null, freeShippingThreshold = 499): PaymentSummary {
  const subtotal = Math.round(items.reduce(
    (acc, item) => {
      if (item.isAvailable === false) return acc;
      return acc + (item.unitPrice || (item.product as any)?.sellingPrice || 0) * item.quantity;
    },
    0
  ) * 100) / 100;

  let discount = 0;
  if (coupon) {
    if (coupon.type === 'PERCENTAGE') {
      discount = Math.round(subtotal * coupon.value) / 100;
    } else if (coupon.type === 'FIXED_AMOUNT') {
      discount = Math.round(Math.min(coupon.value, subtotal) * 100) / 100;
    }
  }

  const shipping = subtotal >= freeShippingThreshold || subtotal === 0 || coupon?.type === 'FREE_SHIPPING' ? 0 : 99;
  return {
    subtotal,
    discount,
    tax: 0,
    shipping,
    total: Math.max(0, Math.round((subtotal - discount + shipping) * 100) / 100),
    currency: 'INR',
    freeShippingThreshold,
  };
}

function getItemKey(productId: string, variantSku?: string, color?: string, size?: string): string {
  return `${productId}__${variantSku || ''}__${color || ''}__${size || ''}`;
}

interface MinimalCartItem {
  variantId?: string;
  productId?: string;
  quantity: number;
}

function getLocalCartData(): CartData | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) return null;

    const items: CartItem[] = parsed.items.map((i: any) => ({
      id: i.id || i.variantId || i.productId || `item-${Date.now()}`,
      productId: i.productId || '',
      variantId: i.variantId || undefined,
      quantity: Math.max(1, Number(i.quantity) || 1),
      unitPrice: 0,
      product: { id: i.productId || '', name: 'Loading...', sellingPrice: 0 },
    }));

    return {
      items,
      summary: computeSummary(items, parsed.appliedCoupon || null, parsed.summary?.freeShippingThreshold || 499),
      appliedCoupon: parsed.appliedCoupon || null,
    };
  } catch {
    return null;
  }
}

function saveLocalCartData(data: CartData) {
  if (typeof window === 'undefined') return;

  try {
    const minimalItems: MinimalCartItem[] = (data.items || []).map((item) => {
      if (item.variantId) {
        return {
          variantId: item.variantId,
          quantity: item.quantity,
        };
      }
      return {
        productId: item.productId,
        quantity: item.quantity,
      };
    });

    localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify({
        items: minimalItems,
        appliedCoupon: data.appliedCoupon || null,
      })
    );
  } catch {
    // ignore storage quota issues for a simple browser cart
  }
}

const CartContext = createContext<CartState | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cartData, setCartData] = useState<CartData>({
    items: [],
    summary: computeSummary([], null),
    appliedCoupon: null,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isHydrated, setIsHydrated] = useState(false);
  const hydratedRef = useRef(false);
  const initialHydratedRef = useRef(false);

  const itemsRef = useRef<CartItem[]>(cartData.items);
  const couponRef = useRef<AppliedCoupon | null>(cartData.appliedCoupon || null);
  const isSyncingRef = useRef(false);

  useEffect(() => {
    itemsRef.current = cartData.items;
    couponRef.current = cartData.appliedCoupon || null;
    if (hydratedRef.current) {
      saveLocalCartData({
        ...cartData,
        items: cartData.items,
        summary: computeSummary(cartData.items, cartData.appliedCoupon || null, cartData.summary?.freeShippingThreshold || 499),
      });
    }
  }, [cartData]);

  const applyItems = useCallback((items: CartItem[]) => {
    setCartData((prev) => {
      const next = {
        ...prev,
        items,
        summary: computeSummary(items, prev.appliedCoupon || null, prev.summary?.freeShippingThreshold || 499),
      };
      saveLocalCartData(next);
      return next;
    });
  }, []);

  const addItem = useCallback((dto: AddToCartDto, productFallback?: any) => {
    const variantId =
      dto.variantId ||
      (dto as any)?.variant?.id ||
      productFallback?.selectedVariant?.id ||
      productFallback?.variants?.find((v: any) => v.sku === dto.variantSku)?.id;

    const currentItems = [...itemsRef.current];
    const existingIndex = currentItems.findIndex((item) => {
      if (variantId && item.variantId) {
        return item.variantId === variantId;
      }
      return (
        item.productId === dto.productId &&
        (!dto.variantSku || item.variantSku === dto.variantSku) &&
        (!dto.selectedColor || item.selectedColor === dto.selectedColor) &&
        (!dto.selectedSize || item.selectedSize === dto.selectedSize)
      );
    });

    const finalPrice = productFallback?.sellingPrice ?? (dto as any).unitPrice ?? 0;
    const finalProduct = productFallback || { id: dto.productId, name: 'Product', sellingPrice: finalPrice };

    const nextItems = [...currentItems];
    if (existingIndex >= 0) {
      nextItems[existingIndex] = {
        ...nextItems[existingIndex],
        variantId: variantId || nextItems[existingIndex].variantId,
        quantity: nextItems[existingIndex].quantity + dto.quantity,
        unitPrice: finalPrice || nextItems[existingIndex].unitPrice,
        product: finalProduct || nextItems[existingIndex].product,
      };
    } else {
      nextItems.push({
        id: variantId || `${dto.productId}-${Date.now()}`,
        productId: dto.productId,
        variantId,
        variantSku: dto.variantSku,
        selectedColor: dto.selectedColor,
        selectedSize: dto.selectedSize,
        quantity: dto.quantity,
        unitPrice: finalPrice,
        product: finalProduct,
      } as CartItem);
    }

    applyItems(nextItems);
  }, [applyItems]);

  const updateQuantity = useCallback((itemId: string, quantity: number) => {
    const nextItems = itemsRef.current
      .map((item) => (item.id === itemId ? { ...item, quantity: Math.max(0, quantity) } : item))
      .filter((item) => item.quantity > 0);

    applyItems(nextItems);
  }, [applyItems]);

  const removeItem = useCallback((itemId: string) => {
    applyItems(itemsRef.current.filter((item) => item.id !== itemId));
  }, [applyItems]);

  const removeProduct = useCallback((productId: string) => {
    applyItems(itemsRef.current.filter((item) => item.productId !== productId));
  }, [applyItems]);

  const clearCart = useCallback(async () => {
    const empty: CartData = { items: [], summary: defaultSummary, appliedCoupon: null };
    setCartData(empty);
    saveLocalCartData(empty);
  }, []);

  const applyCoupon = useCallback(async (code: string) => {
    const normalized = code.trim();
    if (!normalized) return;

    const coupon = await checkoutService.validateCoupon(normalized, cartData.summary.subtotal);
    setCartData((prev) => {
      const next = {
        ...prev,
        appliedCoupon: coupon,
        summary: computeSummary(prev.items, coupon, prev.summary?.freeShippingThreshold || 499),
      };
      saveLocalCartData(next);
      return next;
    });
  }, [cartData.summary.subtotal]);

  const refreshCart = useCallback(async () => {
    const local = getLocalCartData();
    if (local) {
      setCartData(local);
    }
  }, []);

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessages, setSyncMessages] = useState<string[]>([]);

  const dismissSyncMessages = useCallback(() => {
    setSyncMessages([]);
  }, []);

  const hasUnavailableItems = useMemo(
    () => cartData.items.some((item) => item.isAvailable === false),
    [cartData.items]
  );

  const syncCart = useCallback(async (couponCodeOverride?: string | null): Promise<{ hasChanges: boolean; messages: string[]; hasUnavailableItems: boolean }> => {
    if (isSyncingRef.current) {
      return { hasChanges: false, messages: [], hasUnavailableItems: false };
    }

    const local = getLocalCartData();
    const activeItems = local?.items?.length ? local.items : itemsRef.current;
    if (!activeItems || activeItems.length === 0) {
      setSyncMessages([]);
      return { hasChanges: false, messages: [], hasUnavailableItems: false };
    }

    try {
      isSyncingRef.current = true;
      setIsSyncing(true);
      const selectedCoupon = local ? local.appliedCoupon : couponRef.current;
      const couponCode = couponCodeOverride !== undefined
        ? (couponCodeOverride || undefined)
        : (selectedCoupon?.source === 'STOREWIDE' ? undefined : selectedCoupon?.code);
      const syncResult = await cartService.syncCart({
        items: activeItems.map((i) => ({
          id: i.id,
          productId: i.productId || undefined,
          variantId: i.variantId || undefined,
          quantity: i.quantity,
        })),
        couponCode,
      });

      const updatedCartItems: CartItem[] = syncResult.items.map((item) => {
        const existing = activeItems.find(
          (ai) =>
            ai.id === item.id ||
            (item.variantId && ai.variantId === item.variantId) ||
            (ai.productId === item.productId &&
              ai.variantSku === item.variantSku &&
              ai.selectedColor === item.selectedColor &&
              ai.selectedSize === item.selectedSize)
        );

        return {
          id: item.id || existing?.id,
          productId: item.productId,
          variantId: item.variantId || existing?.variantId,
          variantSku: item.variantSku || undefined,
          selectedColor: item.selectedColor || undefined,
          selectedSize: item.selectedSize || undefined,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          originalPrice: item.originalPrice,
          isAvailable: item.isAvailable,
          unavailableReason: item.unavailableReason,
          priceChanged: item.priceChanged,
          oldPrice: item.oldPrice,
          product: {
            ...(existing?.product || {}),
            id: item.product.id,
            name: item.product.name,
            slug: item.product.slug || (existing?.product as any)?.slug || '',
            sku: item.product.sku || (existing?.product as any)?.sku,
            sellingPrice: item.product.sellingPrice,
            mrp: item.product.originalPrice ?? (existing?.product as any)?.mrp,
            variants:
              (existing?.product as any)?.variants ||
              (item.variantSku || item.selectedColor
                ? [
                    {
                      id: item.variantSku || 'variant',
                      sku: item.variantSku || '',
                      colorValue: item.selectedColor || undefined,
                      size: item.selectedSize || undefined,
                      media: item.product.primaryImageUrl
                        ? [{ id: 'primary', url: item.product.primaryImageUrl, isPrimary: true, sortOrder: 0 }]
                        : [],
                    } as any,
                  ]
                : []),
          } as any,
        };
      });

      const nextCartData: CartData = {
        items: updatedCartItems,
        summary: syncResult.summary,
        appliedCoupon: syncResult.appliedCoupon,
      };

      setCartData(nextCartData);
      saveLocalCartData(nextCartData);

      const hasChanges = syncResult.hasPriceChanges || syncResult.hasUnavailableItems;
      if (syncResult.messages && syncResult.messages.length > 0) {
        setSyncMessages(syncResult.messages);
      }

      return {
        hasChanges,
        messages: syncResult.messages || [],
        hasUnavailableItems: syncResult.hasUnavailableItems,
      };
    } catch (err) {
      console.error('Failed to sync cart against catalog:', err);
      return { hasChanges: false, messages: [], hasUnavailableItems: false };
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  }, []);

  const removeCoupon = useCallback(async () => {
    setCartData((prev) => {
      const next = {
        ...prev,
        appliedCoupon: null,
        summary: computeSummary(prev.items, null, prev.summary?.freeShippingThreshold || 499),
      };
      saveLocalCartData(next);
      return next;
    });
    await syncCart(null);
  }, [syncCart]);

  useEffect(() => {
    if (initialHydratedRef.current) return;
    initialHydratedRef.current = true;
    hydratedRef.current = true;
    const cached = getLocalCartData();
    if (cached && cached.items.length > 0) {
      setCartData(cached);
      setIsLoading(false);
      setIsHydrated(true);
      void syncCart();
    } else {
      setIsLoading(false);
      setIsHydrated(true);
    }
  }, [syncCart]);

  const count = useMemo(() => cartData.items.reduce((sum, item) => sum + item.quantity, 0), [cartData.items]);

  const value = useMemo(
    () => ({
      items: cartData.items,
      summary: cartData.summary,
      appliedCoupon: cartData.appliedCoupon || null,
      count,
      isLoading,
      isHydrated,
      isSyncing,
      syncMessages,
      hasUnavailableItems,
      addItem,
      updateQuantity,
      removeItem,
      removeProduct,
      clearCart,
      applyCoupon,
      removeCoupon,
      refreshCart,
      syncCart,
      dismissSyncMessages,
    }),
    [
      addItem,
      applyCoupon,
      cartData,
      clearCart,
      count,
      dismissSyncMessages,
      hasUnavailableItems,
      isHydrated,
      isLoading,
      isSyncing,
      refreshCart,
      removeCoupon,
      removeItem,
      removeProduct,
      syncCart,
      syncMessages,
      updateQuantity,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCartStore() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCartStore must be used within CartProvider');
  return ctx;
}
