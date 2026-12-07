import React from 'react';
import styles from './FormField.module.css';

export function FormField({ children, error }: { children: React.ReactNode; error?: string }) {
  return (
    <div className={styles.field}>
      {children}
      {error && <p className={styles.error}>{error}</p>}
    </div>
  );
}
