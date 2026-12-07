import React from 'react';
import clsx from 'clsx';
import styles from './Grid.module.css';
import { theme } from '@dclub/config';

export interface GridProps extends React.HTMLAttributes<HTMLDivElement> {
  columns?: number | { mobile?: number; tablet?: number; desktop?: number };
  gap?: keyof typeof theme.spacing;
  children: React.ReactNode;
}

export function Grid({ columns = 1, gap = 16, className, style, children, ...props }: GridProps) {
  // If columns is a number, we apply a consistent grid
  const isNumber = typeof columns === 'number';
  
  // Custom styles via CSS variables to avoid generating too many classes
  const customStyles = {
    ...style,
    '--grid-gap': `var(--space-${String(gap)})`,
    '--grid-cols': isNumber ? columns : columns.mobile || 1,
    '--grid-cols-tablet': !isNumber && columns.tablet ? columns.tablet : undefined,
    '--grid-cols-desktop': !isNumber && columns.desktop ? columns.desktop : undefined,
  } as React.CSSProperties;

  return (
    <div
      className={clsx(styles.grid, !isNumber && styles.responsive, className)}
      style={customStyles}
      {...props}
    >
      {children}
    </div>
  );
}
