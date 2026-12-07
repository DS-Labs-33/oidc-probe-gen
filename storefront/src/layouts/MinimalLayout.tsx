import React from 'react';
import styles from './UtilityLayouts.module.css';

export function MinimalLayout({ children }: { children: React.ReactNode }) {
  return <main className={styles.minimal}>{children}</main>;
}
