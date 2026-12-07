'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { useDialog } from './DialogContext';
import { useRouter } from 'next/navigation';

interface FormSafetyContextProps {
  isDirty: boolean;
  setIsDirty: (dirty: boolean) => void;
  checkUnsavedChanges: (onProceed: () => void) => void;
  registerActiveForm: (onSave: () => Promise<void>) => void;
  unregisterActiveForm: () => void;
}

const FormSafetyContext = createContext<FormSafetyContextProps | undefined>(undefined);

export const useFormSafety = () => {
  const context = useContext(FormSafetyContext);
  if (!context) {
    throw new Error('useFormSafety must be used within a FormSafetyProvider');
  }
  return context;
};

export const FormSafetyProvider = ({ children }: { children: ReactNode }) => {
  const [isDirty, setIsDirty] = useState(false);
  const dialog = useDialog();
  const router = useRouter();

  // 1. Intercept Browser Refresh / Tab Close
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = ''; // Required for legacy browsers
        return '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const [activeOnSave, setActiveOnSave] = useState<(() => Promise<void>) | null>(null);

  const registerActiveForm = useCallback((onSave: () => Promise<void>) => {
    setActiveOnSave(() => onSave);
  }, []);

  const unregisterActiveForm = useCallback(() => {
    setActiveOnSave(null);
  }, []);

  const checkUnsavedChanges = useCallback((onProceed: () => void) => {
    if (!isDirty) {
      onProceed();
      return;
    }

    dialog.showDialog({
      type: 'warning',
      title: 'Unsaved Changes',
      message: 'You have unsaved changes on this page. What would you like to do?',
      confirmText: 'Discard',
      cancelText: 'Stay',
      onConfirm: () => {
        setIsDirty(false); // Reset so it doesn't trigger again on actual navigation
        setTimeout(() => {
          window.location.reload();
        }, 50);
      },
      extraAction: activeOnSave ? {
        label: 'Save',
        onClick: async () => {
          await activeOnSave();
          setIsDirty(false);
        }
      } : undefined
    });
  }, [isDirty, dialog, activeOnSave]);

  // 2. Intercept Browser Back Button
  useEffect(() => {
    if (!isDirty) return;

    // Push a dummy state so the back button doesn't immediately leave the page
    window.history.pushState(null, '', window.location.href);

    const handlePopState = (e: PopStateEvent) => {
      // User pressed back button
      // Prevent immediate navigation by pushing state again
      window.history.pushState(null, '', window.location.href);
      
      checkUnsavedChanges(() => {
        // If they chose to discard, we actually go back 2 steps
        // (1 step to undo our recent dummy state, 1 step to actually go back)
        window.history.go(-2);
      });
    };

    window.addEventListener('popstate', handlePopState);
    
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isDirty, checkUnsavedChanges]);

  return (
    <FormSafetyContext.Provider value={{ 
      isDirty, setIsDirty, checkUnsavedChanges, 
      registerActiveForm, unregisterActiveForm
    }}>
      {children}
    </FormSafetyContext.Provider>
  );
};

