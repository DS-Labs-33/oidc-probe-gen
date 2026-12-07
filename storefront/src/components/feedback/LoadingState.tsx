import React from 'react';
import { Container, Skeleton, Spinner } from '@dclub/ui';
import styles from './feedback.module.css';

export function LoadingState({ label = 'Loading' }: { label?: string }) {
  return (
    <Container className={styles.state}>
      <Spinner />
      <span className={styles.message}>{label}</span>
      <Skeleton width="100%" height={80} />
    </Container>
  );
}
