'use client';

import React, { createContext, useContext, useState, useCallback, useMemo, ReactNode } from 'react';

type DialogType = 'info' | 'warning' | 'error' | 'success' | 'confirm';

interface DialogOptions {
  title: string;
  message: string;
  type?: DialogType;
  onConfirm?: () => void | Promise<void>;
  onCancel?: () => void;
  confirmText?: string;
  cancelText?: string;
  extraAction?: {
    label: string;
    onClick: () => void | Promise<void>;
  };
}

interface DialogContextProps {
  showDialog: (options: DialogOptions) => void;
  confirm: (options: Omit<DialogOptions, 'type'>) => void;
  error: (options: Omit<DialogOptions, 'type'>) => void;
  success: (options: Omit<DialogOptions, 'type'>) => void;
  warning: (options: Omit<DialogOptions, 'type'>) => void;
  closeDialog: () => void;
}

const DialogContext = createContext<DialogContextProps | undefined>(undefined);

export const useDialog = () => {
  const context = useContext(DialogContext);
  if (!context) {
    throw new Error('useDialog must be used within a DialogProvider');
  }
  return context;
};

export const DialogProvider = ({ children }: { children: ReactNode }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<DialogOptions | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const timeoutRef = React.useRef<NodeJS.Timeout | null>(null);
  const dialogVersionRef = React.useRef(0);

  const clearOptionsDeferred = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setOptions(null);
      timeoutRef.current = null;
    }, 300); // Wait for animation
  };

  const closeDialog = useCallback(() => {
    dialogVersionRef.current += 1;
    setIsOpen(false);
    setIsProcessing(false);
    if (options?.onCancel) {
      options.onCancel();
    }
    clearOptionsDeferred();
  }, [options]);

  const handleConfirm = async () => {
    if (options?.onConfirm) {
      const versionAtStart = dialogVersionRef.current;
      setIsProcessing(true);
      try {
        await options.onConfirm();
      } catch (err) {
        console.error(err);
      } finally {
        setIsProcessing(false);
        // Only close if onConfirm did not open a replacement dialog (e.g. success/error)
        if (dialogVersionRef.current === versionAtStart) {
          setIsOpen(false);
          clearOptionsDeferred();
        }
      }
    } else {
      setIsOpen(false);
      clearOptionsDeferred();
    }
  };

  const showDialog = useCallback((opts: DialogOptions) => {
    dialogVersionRef.current += 1;
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setOptions({ type: 'info', confirmText: 'OK', cancelText: 'Cancel', ...opts });
    setIsOpen(true);
  }, []);

  const confirm = useCallback((opts: Omit<DialogOptions, 'type'>) => showDialog({ ...opts, type: 'confirm' }), [showDialog]);
  const error = useCallback((opts: Omit<DialogOptions, 'type'>) => showDialog({ ...opts, type: 'error' }), [showDialog]);
  const success = useCallback((opts: Omit<DialogOptions, 'type'>) => showDialog({ ...opts, type: 'success' }), [showDialog]);
  const warning = useCallback((opts: Omit<DialogOptions, 'type'>) => showDialog({ ...opts, type: 'warning' }), [showDialog]);

  const contextValue = useMemo(() => ({
    showDialog,
    confirm,
    error,
    success,
    warning,
    closeDialog,
  }), [showDialog, confirm, error, success, warning, closeDialog]);

  // Icon mapping
  const getIcon = () => {
    switch (options?.type) {
      case 'error':
        return (
          <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
            <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>
          </div>
        );
      case 'warning':
      case 'confirm':
        return (
          <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
            <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
          </div>
        );
      case 'success':
        return (
          <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
            <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
          </div>
        );
      default:
        return (
          <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#e0e7ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
            <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
          </div>
        );
    }
  };

  return (
    <DialogContext.Provider value={contextValue}>
      {children}
      
      {/* Backdrop */}
      {isOpen && (
        <div 
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.4)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            animation: 'fadeIn 0.2s ease-out'
          }}
          onClick={closeDialog}
        >
          {/* Dialog Modal */}
          <div 
            style={{
              backgroundColor: 'var(--bg-panel, #ffffff)',
              borderRadius: '1rem',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
              width: '100%',
              maxWidth: '400px',
              padding: '2rem',
              position: 'relative',
              animation: 'slideUp 0.2s ease-out'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {getIcon()}
            
            <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-main)' }}>
              {options?.title}
            </h3>
            
            <p style={{ margin: '0 0 1.5rem 0', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              {options?.message}
            </p>
            
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', width: '100%' }}>
              {(options?.type === 'confirm' || options?.type === 'warning' || options?.onCancel || options?.cancelText) && (
                <button 
                  onClick={closeDialog}
                  disabled={isProcessing}
                  className="btn btn-outline"
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  {options?.cancelText || 'Cancel'}
                </button>
              )}
              
              {options?.extraAction && (
                <button 
                  onClick={async () => {
                    setIsProcessing(true);
                    try {
                      await options!.extraAction!.onClick();
                      // We don't call closeDialog here because if it succeeds, extraAction should handle it,
                      // or if it opens a new dialog (like success), we don't want to close that new dialog.
                    } catch (err) {
                      // If it fails, the error handler inside the extraAction will typically show an error dialog.
                    } finally {
                      setIsProcessing(false);
                    }
                  }}
                  disabled={isProcessing}
                  className="btn btn-outline"
                  style={{ flex: 1, justifyContent: 'center', borderColor: 'var(--primary)', color: 'var(--primary)' }}
                >
                  {options.extraAction.label}
                </button>
              )}
              
              <button 
                onClick={handleConfirm}
                disabled={isProcessing}
                className="btn"
                style={{
                  flex: 1, 
                  justifyContent: 'center',
                  backgroundColor: options?.type === 'error' ? '#ef4444' : 'var(--primary)',
                  color: '#ffffff',
                  border: 'none',
                  opacity: isProcessing ? 0.7 : 1,
                  cursor: isProcessing ? 'not-allowed' : 'pointer'
                }}
              >
                {isProcessing ? 'Processing...' : (options?.confirmText || 'OK')}
              </button>
            </div>
          </div>
        </div>
      )}
      
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(10px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}} />
    </DialogContext.Provider>
  );
};
