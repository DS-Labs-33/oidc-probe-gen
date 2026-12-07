'use client';

import React, { useState, useRef, useEffect } from 'react';
import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';
import styles from './Select.module.css';

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectProps {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  error?: string;
  helperText?: string;
  fullWidth?: boolean;
  className?: string;
  id?: string;
  disabled?: boolean;
}

export const Select = React.forwardRef<HTMLDivElement, SelectProps>(
  ({ options, value, onChange, placeholder = 'Select...', className, label, error, helperText, fullWidth = false, id, disabled }, ref) => {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const generatedId = React.useId();
    const selectId = id || generatedId;

    const selectedOption = options.find((opt) => opt.value === value);

    useEffect(() => {
      function handleClickOutside(event: MouseEvent) {
        if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
          setIsOpen(false);
        }
      }
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
      <div className={clsx(styles.wrapper, fullWidth && styles.fullWidth, className)}>
        {label && (
          <label htmlFor={selectId} className={styles.label}>
            {label}
          </label>
        )}
        
        <div ref={dropdownRef} style={{ position: 'relative' }}>
          <div 
            ref={ref}
            id={selectId}
            onClick={() => !disabled && setIsOpen(!isOpen)}
            className={clsx(styles.select, error && styles.hasError, disabled && styles.disabled)}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              cursor: disabled ? 'not-allowed' : 'pointer',
              color: selectedOption ? 'inherit' : 'var(--text-muted)'
            }}
          >
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            <div className={styles.iconWrapper} style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', position: 'relative', pointerEvents: 'none' }}>
              <ChevronDown size={16} />
            </div>
          </div>
          
          {isOpen && !disabled && (
            <div style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              right: 0,
              marginTop: '0.5rem',
              backgroundColor: '#fff',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1), 0 4px 6px -2px rgba(0,0,0,0.05)',
              zIndex: 100,
              overflow: 'hidden',
              maxHeight: '250px',
              overflowY: 'auto'
            }}>
              {options.map((option) => (
                <div
                  key={option.value}
                  onClick={() => {
                    onChange(option.value);
                    setIsOpen(false);
                  }}
                  style={{
                    padding: '0.625rem 1rem',
                    cursor: 'pointer',
                    backgroundColor: option.value === value ? 'var(--bg-subtle)' : 'transparent',
                    color: option.value === value ? 'var(--primary)' : 'inherit',
                    fontSize: '0.875rem',
                    fontWeight: option.value === value ? 600 : 400,
                    transition: 'background-color 0.1s'
                  }}
                  onMouseEnter={(e) => {
                    if (option.value !== value) e.currentTarget.style.backgroundColor = 'var(--bg-subtle)';
                  }}
                  onMouseLeave={(e) => {
                    if (option.value !== value) e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  {option.label}
                </div>
              ))}
            </div>
          )}
        </div>

        {error && (
          <p id={`${selectId}-error`} className={styles.errorText}>
            {error}
          </p>
        )}
        {helperText && !error && (
          <p id={`${selectId}-helper`} className={styles.helperText}>
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Select.displayName = 'Select';
