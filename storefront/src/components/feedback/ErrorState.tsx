import React from 'react';
import { Alert, Button, Container } from '@dclub/ui';
import styles from './feedback.module.css';

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Container className={styles.state}>
      <Alert variant="danger" title="Something went wrong">
        {message}
      </Alert>
      {onRetry && <Button onClick={onRetry}>Retry</Button>}
    </Container>
  );
}
