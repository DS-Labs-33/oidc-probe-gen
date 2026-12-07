import React from 'react';
import clsx from 'clsx';
import { Minus, Plus } from 'lucide-react';
import styles from './QuantitySelector.module.css';

export interface QuantitySelectorProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  className?: string;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const QuantitySelector = React.forwardRef<HTMLDivElement, QuantitySelectorProps>(
  ({ className, value, min = 1, max = 99, onChange, disabled, label, size = 'md' }, ref) => {
    
    const handleDecrement = (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      if (value > min) onChange(value - 1);
    };

    const handleIncrement = (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      if (value < max) onChange(value + 1);
    };

    return (
      <div
        className={clsx(styles.wrapper, className)}
        ref={ref}
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        {label && <span className={styles.label}>{label}</span>}
        <div className={clsx(styles.container, styles[size])}>
          <button
            type="button"
            className={styles.button}
            onClick={handleDecrement}
            disabled={disabled || value <= min}
            aria-label="Decrease quantity"
          >
            <Minus size={16} />
          </button>
          <span className={styles.value} aria-live="polite">
            {value}
          </span>
          <button
            type="button"
            className={styles.button}
            onClick={handleIncrement}
            disabled={disabled || value >= max}
            aria-label="Increase quantity"
          >
            <Plus size={16} />
          </button>
        </div>
      </div>
    );
  }
);

QuantitySelector.displayName = 'QuantitySelector';
