'use client';

import { useEffect } from 'react';
import { Button, Container } from '@dclub/ui';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled web error:', error);
  }, [error]);

  return (
    <Container style={{ padding: '6rem 1rem', textAlign: 'center' }}>
      <h2 style={{ fontSize: '2rem', marginBottom: '1rem' }}>Something went wrong!</h2>
      <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>
        We encountered an unexpected error while loading this page.
      </p>
      <Button variant="primary" onClick={() => reset()}>
        Try Again
      </Button>
    </Container>
  );
}
