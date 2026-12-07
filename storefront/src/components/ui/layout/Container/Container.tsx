import React from 'react';
import clsx from 'clsx';
import styles from './Container.module.css';

export interface ContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'fluid';
  children: React.ReactNode;
}

export function Container({ size = 'lg', className, children, ...props }: ContainerProps) {
  return (
    <div className={clsx(styles.container, styles[size], className)} {...props}>
      {children}
    </div>
  );
}
