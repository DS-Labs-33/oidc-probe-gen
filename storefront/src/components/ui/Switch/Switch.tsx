import React from 'react';
import clsx from 'clsx';
import styles from './Switch.module.css';

export interface SwitchProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export const Switch = React.forwardRef<HTMLInputElement, SwitchProps>(
  ({ className, label, id, disabled, checked, ...props }, ref) => {
    const generatedId = React.useId();
    const switchId = id || generatedId;

    return (
      <div className={clsx(styles.wrapper, className)}>
        <div className={styles.switchWrapper}>
          <input
            type="checkbox"
            role="switch"
            ref={ref}
            id={switchId}
            className={styles.input}
            disabled={disabled}
            checked={checked}
            aria-checked={checked}
            {...props}
          />
          <div className={clsx(styles.customSwitch, checked && styles.checked, disabled && styles.disabled)}>
            <div className={styles.thumb} />
          </div>
        </div>
        {label && (
          <label htmlFor={switchId} className={clsx(styles.label, disabled && styles.labelDisabled)}>
            {label}
          </label>
        )}
      </div>
    );
  }
);

Switch.displayName = 'Switch';
