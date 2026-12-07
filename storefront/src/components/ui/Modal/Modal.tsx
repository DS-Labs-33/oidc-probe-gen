'use client';

import React, { useEffect } from 'react';
import clsx from 'clsx';
import { X } from 'lucide-react';
import styles from './Modal.module.css';

export interface ModalProps extends React.HTMLAttributes<HTMLDivElement> {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const Modal = React.forwardRef<HTMLDivElement, ModalProps>(
  ({ className, isOpen, onClose, title, size = 'md', children, ...props }, ref) => {
    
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
          className={clsx(styles.modal, styles[size], className)}
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? 'modal-title' : undefined}
          {...props}
        >
          {title && (
            <div className={styles.header}>
              <h2 id="modal-title" className={styles.title}>{title}</h2>
              <button className={styles.closeButton} onClick={onClose} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>
          )}
          {!title && (
            <button className={clsx(styles.closeButton, styles.floatingClose)} onClick={onClose} aria-label="Close modal">
              <X size={20} />
            </button>
          )}
          <div className={styles.content}>
            {children}
          </div>
        </div>
      </div>
    );
  }
);

Modal.displayName = 'Modal';
