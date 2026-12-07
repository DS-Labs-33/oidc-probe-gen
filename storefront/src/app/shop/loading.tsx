import React from 'react';
import { Container, Skeleton } from '@dclub/ui';
import { ProductCardSkeleton } from '../../components/ProductCard';
import styles from './page.module.css';

export default function ShopLoading() {
  return (
    <Container size="fluid" className={styles.shopContainer} aria-hidden="true">
      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <Skeleton variant="rectangular" width="100%" height={420} />
        </aside>

        <main className={styles.main}>
          <div className={styles.toolbar}>
            <Skeleton variant="text" width={96} height={18} />
            <div className={styles.mobileSelectWrapper}>
              <Skeleton variant="rectangular" width={92} height={36} />
            </div>
          </div>

          <div className={styles.grid}>
            {Array.from({ length: 8 }).map((_, i) => (
              <ProductCardSkeleton key={`shop-loading-skeleton-${i}`} />
            ))}
          </div>
        </main>
      </div>
    </Container>
  );
}
