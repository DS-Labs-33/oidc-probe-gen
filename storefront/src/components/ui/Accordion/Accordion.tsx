'use client';

import React, { useState } from 'react';
import clsx from 'clsx';
import { ChevronDown, ChevronUp } from 'lucide-react';
import styles from './Accordion.module.css';

export interface AccordionItem {
  id: string;
  title: string;
  content: React.ReactNode;
}

export interface AccordionProps extends React.HTMLAttributes<HTMLDivElement> {
  items: AccordionItem[];
  allowMultiple?: boolean;
  defaultOpenItems?: string[];
}

export const Accordion = React.forwardRef<HTMLDivElement, AccordionProps>(
  ({ className, items, allowMultiple = false, defaultOpenItems = [], ...props }, ref) => {
    const [openItems, setOpenItems] = useState<string[]>(defaultOpenItems);

    const toggleItem = (id: string) => {
      if (allowMultiple) {
        setOpenItems((prev) =>
          prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        );
      } else {
        setOpenItems((prev) => (prev.includes(id) ? [] : [id]));
      }
    };

    return (
      <div ref={ref} className={clsx(styles.accordion, className)} {...props}>
        {items.map((item) => {
          const isOpen = openItems.includes(item.id);
          return (
            <div key={item.id} className={styles.item}>
              <button
                type="button"
                className={clsx(styles.header, isOpen && styles.headerOpen)}
                onClick={() => toggleItem(item.id)}
                aria-expanded={isOpen}
                aria-controls={`content-${item.id}`}
                id={`header-${item.id}`}
              >
                <span className={styles.title}>{item.title}</span>
                <span className={styles.iconWrapper}>
                  {isOpen ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                </span>
              </button>
              <div
                id={`content-${item.id}`}
                role="region"
                aria-labelledby={`header-${item.id}`}
                className={clsx(styles.content, isOpen && styles.contentOpen)}
                hidden={!isOpen}
              >
                <div className={styles.contentInner}>{item.content}</div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }
);

Accordion.displayName = 'Accordion';
