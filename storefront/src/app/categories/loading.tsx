import React from 'react';
import { Container, Skeleton } from '@dclub/ui';
import styles from './categories.module.css';

export default function CategoriesLoading() {
  return (
    <div className={styles.page} aria-hidden="true">
      <div className={styles.header} style={{ backgroundColor: 'transparent' }}>
        <Container>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <Skeleton variant="text" width={220} height={32} />
            <Skeleton variant="text" width="55%" height={18} />
          </div>
        </Container>
      </div>

      <Container>
        <div className={styles.grid}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton
              key={i}
              variant="rectangular"
              className={styles.card}
              style={{
                height: 170,
                border: 'none',
                boxShadow: 'none',
                backgroundColor: 'rgba(0, 0, 0, 0.08)',
              }}
            />
          ))}
        </div>
      </Container>
    </div>
  );
}
