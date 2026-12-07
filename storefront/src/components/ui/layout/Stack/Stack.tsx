import React from 'react';
import clsx from 'clsx';
import styles from './Stack.module.css';
import { theme } from '@dclub/config';

export interface StackProps extends React.HTMLAttributes<HTMLDivElement> {
  direction?: 'row' | 'column';
  spacing?: keyof typeof theme.spacing;
  align?: 'flex-start' | 'center' | 'flex-end' | 'stretch' | 'baseline';
  justify?: 'flex-start' | 'center' | 'flex-end' | 'space-between' | 'space-around';
  wrap?: boolean;
  inline?: boolean;
  children: React.ReactNode;
}

export function Stack({
  direction = 'column',
  spacing = 16,
  align,
  justify,
  wrap = false,
  inline = false,
  className,
  style,
  children,
  ...props
}: StackProps) {
  return (
    <div
      className={clsx(
        styles.stack,
        inline ? styles.inlineFlex : styles.flex,
        styles[direction],
        wrap && styles.wrap,
        className
      )}
      style={{
        gap: `var(--space-${String(spacing)})`,
        alignItems: align,
        justifyContent: justify,
        ...style,
      }}
      {...props}
    >
      {children}
    </div>
  );
}
