import React from 'react';
import { Container, Skeleton } from '@dclub/ui';
import styles from './page.module.css';

export default function ProductLoading() {
  return (
    <div className={styles.productPage} aria-hidden="true">
      <Container size="xl">
        <div className={styles.mainGrid}>
          <div className={styles.mobileHeader}>
            <Skeleton variant="text" width="80%" height={28} />
          </div>

          <div className={styles.gallerySection}>
            <div className={styles.skeletonGallery}>
              <div className={styles.skeletonThumbnails}>
                <Skeleton variant="rectangular" width="100%" height={80} />
                <Skeleton variant="rectangular" width="100%" height={80} />
                <Skeleton variant="rectangular" width="100%" height={80} />
              </div>
              <Skeleton variant="rectangular" className={styles.skeletonMain} style={{ height: 'auto' }} />
            </div>
          </div>

          <div className={styles.infoSection}>
            <div className={styles.desktopHeader}>
              <Skeleton variant="text" width="80%" height={34} />
            </div>
            <Skeleton variant="text" width="38%" height={28} />
            <Skeleton variant="rectangular" width="100%" height={96} />
            <Skeleton variant="rectangular" width="100%" height={48} />
          </div>
        </div>
      </Container>
    </div>
  );
}
