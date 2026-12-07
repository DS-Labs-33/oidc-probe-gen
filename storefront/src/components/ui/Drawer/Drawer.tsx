'use client';

import React, { useEffect } from 'react';
import clsx from 'clsx';
import { X } from 'lucide-react';
import styles from './Drawer.module.css';

export interface DrawerProps extends React.HTMLAttributes<HTMLDivElement> {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  position?: 'left' | 'right';
  size?: 'sm' | 'md' | 'lg' | 'full';
}

export const Drawer = React.forwardRef<HTMLDivElement, DrawerProps>(
  ({ className, isOpen, onClose, title, position = 'left', size = 'md', children, ...props }, ref) => {
    
    // Prevent body scroll when open
    useEffect(() => {
      if (isOpen) {
        document.body.style.overflow = 'hidden';
      } else {
        document.body.style.overflow = '';
      }
      return () => {
        document.body.style.overflow = '';
      };
    }, [isOpen]);

    // Handle escape key
    useEffect(() => {
      const handleEscape = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      if (isOpen) {
        document.addEventListener('keydown', handleEscape);
      }
      return () => document.removeEventListener('keydown', handleEscape);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    return (
      <div className={styles.overlay}>
        <div className={styles.backdrop} onClick={onClose} aria-hidden="true" />
        <div
          ref={ref}
          className={clsx(styles.drawer, styles[position], styles[size], className)}
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? 'drawer-title' : undefined}
          {...props}
        >
          <div className={styles.header}>
            {title && <h2 id="drawer-title" className={styles.title}>{title}</h2>}
            <button className={styles.closeButton} onClick={onClose} aria-label="Close drawer">
              <X size={24} />
            </button>
          </div>
          <div className={styles.content}>
            {children}
          </div>
        </div>
      </div>
    );
  }
);

Drawer.displayName = 'Drawer';
