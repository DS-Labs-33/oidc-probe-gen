import React from 'react';
import styles from './UtilityLayouts.module.css';

export function AdminLayout({ children }: { children: React.ReactNode }) {
  return <main className={styles.admin}>{children}</main>;
}
