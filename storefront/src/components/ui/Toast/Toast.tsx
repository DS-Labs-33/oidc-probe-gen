import React from 'react';
import clsx from 'clsx';
import { X } from 'lucide-react';
import styles from './Toast.module.css';

export interface ToastProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  onClose?: () => void;
}

export const Toast = React.forwardRef<HTMLDivElement, ToastProps>(
  ({ className, title, description, onClose, ...props }, ref) => {
    return (
      <div ref={ref} className={clsx(styles.toast, className)} role="status" {...props}>
        <div className={styles.content}>
          <div className={styles.title}>{title}</div>
          {description && <div className={styles.description}>{description}</div>}
        </div>
        {onClose && (
          <button
            type="button"
            className={styles.closeButton}
            onClick={onClose}
            aria-label="Close toast"
          >
            <X size={16} />
          </button>
        )}
      </div>
    );
  }
);

Toast.displayName = 'Toast';
