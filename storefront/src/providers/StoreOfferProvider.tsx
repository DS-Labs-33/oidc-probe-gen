'use client';

import React, { createContext, useContext, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api';
import { useCartStore } from '../store';

export interface StoreOfferPublicState {
  active: boolean;
  discountPercentage: number | null;
  barEnabled: boolean;
  barText: string;
}

const EMPTY_STORE_OFFER: StoreOfferPublicState = {
  active: false,
  discountPercentage: null,
  barEnabled: false,
  barText: '',
};

const StoreOfferContext = createContext<StoreOfferPublicState>(EMPTY_STORE_OFFER);

export function StoreOfferProvider({
  initialOffer,
  children,
}: {
  initialOffer: StoreOfferPublicState;
  children: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const { items, isHydrated, syncCart } = useCartStore();
  const previousOfferKey = useRef(`${initialOffer.active}:${initialOffer.discountPercentage ?? ''}`);
  const { data } = useQuery({
    queryKey: ['store-offer'],
    queryFn: async () => {
      const response = await apiClient.get<{ data: StoreOfferPublicState }>('/system/settings/offer-bar');
      return response.data;
    },
    initialData: initialOffer,
    staleTime: 30_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  });

  const offer = data || EMPTY_STORE_OFFER;

  useEffect(() => {
    const currentOfferKey = `${offer.active}:${offer.discountPercentage ?? ''}`;
    if (previousOfferKey.current !== currentOfferKey) {
      previousOfferKey.current = currentOfferKey;
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['infinite_products'] }),
        queryClient.invalidateQueries({ queryKey: ['product'] }),
        queryClient.invalidateQueries({ queryKey: ['product_filters'] }),
      ]);
      if (isHydrated && items.length > 0) void syncCart();
    }
  }, [offer.active, offer.discountPercentage, queryClient, isHydrated, items.length, syncCart]);

  return <StoreOfferContext.Provider value={offer}>{children}</StoreOfferContext.Provider>;
}

export function useStoreOffer(): StoreOfferPublicState {
  return useContext(StoreOfferContext);
}
