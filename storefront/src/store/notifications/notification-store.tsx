'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { generateId } from '@dclub/utils';

export type NotificationType = 'success' | 'error' | 'warning' | 'info';

export interface NotificationMessage {
  id: string;
  type: NotificationType;
  message: string;
}

interface NotificationState {
  notifications: NotificationMessage[];
  notify(type: NotificationType, message: string): void;
  dismiss(id: string): void;
}

const NotificationContext = createContext<NotificationState | undefined>(undefined);

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [notifications, setNotifications] = useState<NotificationMessage[]>([]);

  const notify = useCallback((type: NotificationType, message: string) => {
    setNotifications((current) => [...current, { id: generateId(), type, message }]);
  }, []);

  const dismiss = useCallback((id: string) => {
    setNotifications((current) => current.filter((item) => item.id !== id));
  }, []);

  const value = useMemo(() => ({ notifications, notify, dismiss }), [dismiss, notifications, notify]);

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotificationStore() {
  const context = useContext(NotificationContext);

  if (!context) {
    throw new Error('useNotificationStore must be used within NotificationProvider');
  }

  return context;
}
