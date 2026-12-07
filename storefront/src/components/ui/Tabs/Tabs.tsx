'use client';

import React, { useState } from 'react';
import clsx from 'clsx';
import styles from './Tabs.module.css';

export interface Tab {
  id: string;
  label: string;
  content: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onChange'> {
  tabs: Tab[];
  defaultTabId?: string;
  onChange?: (tabId: string) => void;
}

export const Tabs = React.forwardRef<HTMLDivElement, TabsProps>(
  ({ className, tabs, defaultTabId, onChange, ...props }, ref) => {
    const [activeTab, setActiveTab] = useState(defaultTabId || (tabs.length > 0 ? tabs[0].id : ''));

    const handleTabClick = (tabId: string, disabled?: boolean) => {
      if (disabled) return;
      setActiveTab(tabId);
      if (onChange) onChange(tabId);
    };

    return (
      <div ref={ref} className={clsx(styles.tabsContainer, className)} {...props}>
        <div className={styles.tabList} role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`panel-${tab.id}`}
              id={`tab-${tab.id}`}
              className={clsx(styles.tab, activeTab === tab.id && styles.active)}
              onClick={() => handleTabClick(tab.id, tab.disabled)}
              disabled={tab.disabled}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className={styles.tabPanels}>
          {tabs.map((tab) => (
            <div
              key={tab.id}
              role="tabpanel"
              id={`panel-${tab.id}`}
              aria-labelledby={`tab-${tab.id}`}
              hidden={activeTab !== tab.id}
              className={styles.tabPanel}
            >
              {activeTab === tab.id && tab.content}
            </div>
          ))}
        </div>
      </div>
    );
  }
);

Tabs.displayName = 'Tabs';
