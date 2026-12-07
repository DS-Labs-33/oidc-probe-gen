import React from 'react';
import clsx from 'clsx';
import styles from './SectionTitle.module.css';

export interface SectionTitleProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  subtitle?: string;
  align?: 'left' | 'center' | 'right';
  action?: React.ReactNode;
}

export const SectionTitle = React.forwardRef<HTMLDivElement, SectionTitleProps>(
  ({ className, title, subtitle, align = 'left', action, ...props }, ref) => {
    return (
      <div ref={ref} className={clsx(styles.sectionTitle, styles[align], className)} {...props}>
        <div className={styles.textContainer}>
          <h2 className={styles.title}>{title}</h2>
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        </div>
        {action && <div className={styles.action}>{action}</div>}
      </div>
    );
  }
);

SectionTitle.displayName = 'SectionTitle';
