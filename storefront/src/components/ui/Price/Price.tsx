import React from 'react';
import clsx from 'clsx';
import { formatCurrency } from '@dclub/utils';
import styles from './Price.module.css';

export interface PriceProps extends React.HTMLAttributes<HTMLSpanElement> {
  amount: number;
  currency?: string;
  originalAmount?: number;
  size?: 'sm' | 'md' | 'lg';
}

export const Price = React.forwardRef<HTMLSpanElement, PriceProps>(
  ({ className, amount, currency = 'USD', originalAmount, size = 'md', ...props }, ref) => {
    const isDiscounted = originalAmount !== undefined && originalAmount > amount;

    return (
      <span ref={ref} className={clsx(styles.priceWrapper, styles[size], className)} {...props}>
        <span className={clsx(styles.amount, isDiscounted && styles.discounted)}>
          {formatCurrency(amount, currency)}
        </span>
        {isDiscounted && (
          <span className={styles.originalAmount}>
            {formatCurrency(originalAmount, currency)}
          </span>
        )}
      </span>
    );
  }
);

Price.displayName = 'Price';
