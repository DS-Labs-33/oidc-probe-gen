import React from 'react';
import clsx from 'clsx';
import { Button, ButtonProps } from '../Button';
import styles from './IconButton.module.css';

export interface IconButtonProps extends Omit<ButtonProps, 'leftIcon' | 'rightIcon' | 'children'> {
  icon: React.ReactNode;
  'aria-label': string; // Enforce accessible name
  round?: boolean;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ className, icon, round = false, size = 'md', ...props }, ref) => {
    return (
      <Button
        ref={ref}
        size={size}
        className={clsx(styles.iconButton, round && styles.round, styles[size], className)}
        {...props}
      >
        {icon}
      </Button>
    );
  }
);

IconButton.displayName = 'IconButton';
