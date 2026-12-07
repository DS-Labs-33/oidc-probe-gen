import React from 'react';
import clsx from 'clsx';
import styles from './PlaceholderMedia.module.css';

export interface PlaceholderMediaProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
  aspect?: 'square' | 'portrait' | 'wide';
  tone?: 'light' | 'warm' | 'dark';
}

export const PlaceholderMedia = React.forwardRef<HTMLDivElement, PlaceholderMediaProps>(
  ({ className, label, aspect = 'portrait', tone = 'light', ...props }, ref) => (
    <div
      ref={ref}
      className={clsx(styles.placeholder, styles[`aspect-${aspect}`], styles[`tone-${tone}`], className)}
      role="img"
      aria-label={label}
      {...props}
    >
      <span className={styles.label}>{label}</span>
    </div>
  )
);

PlaceholderMedia.displayName = 'PlaceholderMedia';
