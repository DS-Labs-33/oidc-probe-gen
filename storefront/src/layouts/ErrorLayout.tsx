import React from 'react';
import { Container } from '@dclub/ui';
import styles from './UtilityLayouts.module.css';

export function ErrorLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className={styles.centered}>
      <Container className={styles.narrow}>{children}</Container>
    </main>
  );
}
