import React from 'react';
import clsx from 'clsx';
import styles from './Radio.module.css';

export interface RadioProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const Radio = React.forwardRef<HTMLInputElement, RadioProps>(
  ({ className, label, error, id, disabled, checked, ...props }, ref) => {
    const generatedId = React.useId();
    const radioId = id || generatedId;

    return (
      <div className={clsx(styles.wrapper, className)}>
        <div className={styles.radioWrapper}>
          <input
            type="radio"
            ref={ref}
            id={radioId}
            className={styles.input}
            disabled={disabled}
            checked={checked}
            aria-invalid={!!error}
            {...props}
          />
          <div className={clsx(styles.customRadio, error && styles.hasError, checked && styles.checked, disabled && styles.disabled)}>
            <div className={styles.indicator} />
          </div>
        </div>
        {label && (
          <label htmlFor={radioId} className={clsx(styles.label, disabled && styles.labelDisabled)}>
            {label}
          </label>
        )}
      </div>
    );
  }
);

Radio.displayName = 'Radio';
