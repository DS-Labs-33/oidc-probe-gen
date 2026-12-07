import React from 'react';
import clsx from 'clsx';
import { Badge, BadgeProps } from '../Badge';
import styles from './ProductBadge.module.css';

export interface ProductBadgeProps extends BadgeProps {
  position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
}

export const ProductBadge = React.forwardRef<HTMLSpanElement, ProductBadgeProps>(
  ({ className, position = 'top-left', ...props }, ref) => {
    return (
      <Badge
        ref={ref}
        className={clsx(styles.productBadge, styles[position], className)}
        {...props}
      />
    );
  }
);

ProductBadge.displayName = 'ProductBadge';
