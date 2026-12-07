import React from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import styles from './Checkbox.module.css';

export interface CheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, label, error, id, disabled, checked, ...props }, ref) => {
    const generatedId = React.useId();
    const checkboxId = id || generatedId;

    return (
      <div className={clsx(styles.wrapper, className)}>
        <div className={styles.checkboxWrapper}>
          <input
            type="checkbox"
            ref={ref}
            id={checkboxId}
            className={styles.input}
            disabled={disabled}
            checked={checked}
            aria-invalid={!!error}
            {...props}
          />
          <div className={clsx(styles.customCheckbox, error && styles.hasError, checked && styles.checked, disabled && styles.disabled)}>
            <Check size={14} className={styles.icon} />
          </div>
        </div>
        {label && (
          <label htmlFor={checkboxId} className={clsx(styles.label, disabled && styles.labelDisabled)}>
            {label}
          </label>
        )}
      </div>
    );
  }
);

Checkbox.displayName = 'Checkbox';
