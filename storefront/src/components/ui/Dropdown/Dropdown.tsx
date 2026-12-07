'use client';

import React, { useState, useRef, useEffect } from 'react';
import clsx from 'clsx';
import styles from './Dropdown.module.css';

export interface DropdownItem {
  id: string;
  label: React.ReactNode;
  onClick?: () => void;
}

export interface DropdownProps extends React.HTMLAttributes<HTMLDivElement> {
  trigger: React.ReactNode;
  items: DropdownItem[];
  align?: 'left' | 'right';
}

export const Dropdown = React.forwardRef<HTMLDivElement, DropdownProps>(
  ({ className, trigger, items, align = 'left', ...props }, ref) => {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement | null>(null);

    // Combine forwarded ref and internal ref safely
    const setRefs = (node: HTMLDivElement | null) => {
      containerRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
      }
    };

    useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
        if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
          setIsOpen(false);
        }
      };
      
      if (isOpen) {
        document.addEventListener('mousedown', handleClickOutside);
      }
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    return (
      <div ref={setRefs} className={clsx(styles.dropdown, className)} {...props}>
        <div onClick={() => setIsOpen(!isOpen)} className={styles.triggerWrapper}>
          {trigger}
        </div>
        
        {isOpen && (
          <div className={clsx(styles.menu, styles[align])}>
            <ul className={styles.list} role="menu">
              {items.map((item) => (
                <li key={item.id} role="none">
                  <button
                    className={styles.item}
                    role="menuitem"
                    onClick={() => {
                      if (item.onClick) item.onClick();
                      setIsOpen(false);
                    }}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }
);

Dropdown.displayName = 'Dropdown';
