import React from 'react';
import clsx from 'clsx';
import { X } from 'lucide-react';
import styles from './Tag.module.css';

export interface TagProps extends React.HTMLAttributes<HTMLSpanElement> {
  onRemove?: () => void;
  disabled?: boolean;
}

export const Tag = React.forwardRef<HTMLSpanElement, TagProps>(
  ({ className, children, onRemove, disabled, ...props }, ref) => {
    return (
      <span ref={ref} className={clsx(styles.tag, disabled && styles.disabled, className)} {...props}>
        <span className={styles.label}>{children}</span>
        {onRemove && (
          <button
            type="button"
            className={styles.removeButton}
            onClick={onRemove}
            disabled={disabled}
            aria-label="Remove tag"
          >
            <X size={12} />
          </button>
        )}
      </span>
    );
  }
);

Tag.displayName = 'Tag';
