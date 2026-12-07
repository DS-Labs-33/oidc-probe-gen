import React from 'react';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import styles from './PublicLayout.module.css';
import { getBaseApiUrl } from '../api/client';
import { StoreOfferProvider, type StoreOfferPublicState } from '../providers/StoreOfferProvider';

const EMPTY_STORE_OFFER: StoreOfferPublicState = {
  active: false,
  discountPercentage: null,
  barEnabled: false,
  barText: '',
};

async function loadStoreOffer(): Promise<StoreOfferPublicState> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1500);
    const response = await fetch(`${getBaseApiUrl()}/system/settings/offer-bar`, {
      next: { revalidate: 60 },
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));

    if (!response.ok) return EMPTY_STORE_OFFER;
    const json = await response.json();
    return json?.data || EMPTY_STORE_OFFER;
  } catch {
    return EMPTY_STORE_OFFER;
  }
}

export async function PublicLayout({ children }: { children: React.ReactNode }) {
  const initialOffer = await loadStoreOffer();

  return (
    <StoreOfferProvider initialOffer={initialOffer}>
      <Header />
      <main className={styles.main}>{children}</main>
      <Footer />
    </StoreOfferProvider>
  );
}
