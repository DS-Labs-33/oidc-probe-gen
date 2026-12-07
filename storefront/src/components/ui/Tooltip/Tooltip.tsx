import React from 'react';
import clsx from 'clsx';
import styles from './Tooltip.module.css';

export interface TooltipProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'content'> {
  content: React.ReactNode;
  position?: 'top' | 'right' | 'bottom' | 'left';
  children: React.ReactElement;
}

export const Tooltip = React.forwardRef<HTMLDivElement, TooltipProps>(
  ({ className, content, position = 'top', children, ...props }, ref) => {
    return (
      <div ref={ref} className={clsx(styles.tooltipWrapper, className)} {...props}>
        {children}
        <div className={clsx(styles.tooltipContent, styles[position])} role="tooltip">
          {content}
          <div className={styles.arrow} />
        </div>
      </div>
    );
  }
);

Tooltip.displayName = 'Tooltip';
