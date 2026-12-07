'use client';

import { Button } from '@dclub/ui';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'sans-serif', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', margin: 0 }}>
        <div style={{ textAlign: 'center', padding: '2rem' }}>
          <h2>Application Error</h2>
          <p style={{ color: '#666', marginBottom: '1.5rem' }}>An unexpected error occurred.</p>
          <Button variant="primary" onClick={() => reset()}>
            Reload Application
          </Button>
        </div>
      </body>
    </html>
  );
}
