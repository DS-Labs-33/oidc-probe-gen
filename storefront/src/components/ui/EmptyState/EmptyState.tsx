import React from 'react';
import clsx from 'clsx';
import { PackageOpen } from 'lucide-react';
import styles from './EmptyState.module.css';

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export const EmptyState = React.forwardRef<HTMLDivElement, EmptyStateProps>(
  ({ className, title, description, icon, action, ...props }, ref) => {
    return (
      <div ref={ref} className={clsx(styles.emptyState, className)} {...props}>
        <div className={styles.iconContainer}>
          {icon || <PackageOpen size={48} className={styles.defaultIcon} />}
        </div>
        <h3 className={styles.title}>{title}</h3>
        {description && <p className={styles.description}>{description}</p>}
        {action && <div className={styles.action}>{action}</div>}
      </div>
    );
  }
);

EmptyState.displayName = 'EmptyState';
