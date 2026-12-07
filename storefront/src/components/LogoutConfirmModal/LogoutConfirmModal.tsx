'use client';

import React, { useEffect } from 'react';
import { LogOut, Loader2 } from 'lucide-react';
import styles from './LogoutConfirmModal.module.css';

export interface LogoutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  loading?: boolean;
}

export function LogoutConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  loading = false,
}: LogoutConfirmModalProps) {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, loading]);

  if (!isOpen) return null;

  return (
    <div
      className={styles.modalOverlay}
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-dialog-title"
    >
      <div className={styles.logoutDialog}>
        <div className={styles.logoutDialogIcon} aria-hidden="true">
          <LogOut size={20} strokeWidth={1.5} />
        </div>
        <h3 id="logout-dialog-title" className={styles.logoutDialogTitle}>
          Sign out
        </h3>
        <p className={styles.logoutDialogDesc}>
          You will need to sign in again to access your account, orders, and saved addresses.
        </p>
        <div className={styles.logoutDialogActions}>
          <button
            type="button"
            className={styles.logoutCancelBtn}
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="button"
            className={styles.logoutConfirmBtn}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Loader2 size={16} strokeWidth={1.5} className="animate-spin" /> Signing out...
              </span>
            ) : (
              'Sign Out'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default LogoutConfirmModal;
