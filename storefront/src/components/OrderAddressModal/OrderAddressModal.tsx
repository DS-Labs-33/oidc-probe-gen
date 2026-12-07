'use client';

import React, { useState, useEffect } from 'react';
import type { Order } from '@dclub/types';
import { lookupPincode } from '@dclub/utils';
import { orderService } from '../../services';
import { X, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import styles from './OrderAddressModal.module.css';

export interface OrderAddressModalProps {
  isOpen: boolean;
  order: Order | null;
  onClose: () => void;
  onSuccess: (updatedOrder: Order) => void;
}

export function OrderAddressModal({
  isOpen,
  order,
  onClose,
  onSuccess,
}: OrderAddressModalProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');

  const [isLookingUpPin, setIsLookingUpPin] = useState(false);
  const [pinLookupSuccess, setPinLookupSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Lock body scroll when modal is open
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

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, isSaving]);

  // Pre-fill form from order.shippingAddress
  useEffect(() => {
    if (!isOpen || !order) return;

    const shipping = order.shippingAddress || (order as any).shipping_address || (order.billingAddress as any) || {};
    const name = shipping.fullName || (shipping.firstName ? `${shipping.firstName} ${shipping.lastName || ''}`.trim() : '');
    const rawPhone = shipping.phone ? String(shipping.phone).replace(/\D/g, '').slice(-10) : '';
    const line1 = shipping.addressLine1 || shipping.line1 || '';
    const line2 = shipping.addressLine2 || shipping.line2 || '';
    const pin = shipping.postalCode || shipping.pincode || shipping.zip || '';
    const c = shipping.city || '';
    const s = shipping.state || shipping.region || '';

    setFullName(name);
    setPhone(rawPhone);
    setAddressLine1(line1);
    setAddressLine2(line2);
    setPostalCode(String(pin).replace(/\D/g, '').slice(0, 6));
    setCity(c);
    setState(s);
    setPinLookupSuccess(false);
    setErrorMessage(null);
  }, [isOpen, order]);

  const handlePincodeChange = async (val: string) => {
    const cleaned = val.replace(/\D/g, '').slice(0, 6);
    setPostalCode(cleaned);
    setPinLookupSuccess(false);

    if (cleaned.length === 6) {
      setIsLookingUpPin(true);
      try {
        const loc = await lookupPincode(cleaned);
        if (loc) {
          setCity(loc.city);
          setState(loc.state);
          setPinLookupSuccess(true);
        }
      } catch {
        // Silent error
      } finally {
        setIsLookingUpPin(false);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setErrorMessage(null);

    const cleanFullName = fullName.trim();
    if (cleanFullName.length < 2) {
      setErrorMessage('Please enter full name (at least 2 characters)');
      return;
    }

    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      setErrorMessage('Please enter a valid 10-digit mobile number');
      return;
    }

    const cleanLine1 = addressLine1.trim();
    if (cleanLine1.length < 3) {
      setErrorMessage('Please enter house/flat/street address (at least 3 characters)');
      return;
    }

    const cleanPin = postalCode.replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      setErrorMessage('Please enter a valid 6-digit PIN code');
      return;
    }

    if (!city.trim()) {
      setErrorMessage('City is required');
      return;
    }

    if (!state.trim()) {
      setErrorMessage('State is required');
      return;
    }

    try {
      setIsSaving(true);
      const updated = await orderService.updateOrderAddress(order.id, {
        fullName: cleanFullName,
        phone: cleanPhone,
        addressLine1: cleanLine1,
        addressLine2: addressLine2.trim() || undefined,
        postalCode: cleanPin,
        city: city.trim(),
        state: state.trim(),
      });

      onSuccess(updated);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to update address. Please try again.';
      setErrorMessage(msg);
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen || !order) return null;

  return (
    <div className={styles.modalOverlay} onClick={(e) => { if (e.target === e.currentTarget && !isSaving) onClose(); }}>
      <div className={styles.modalContent} role="dialog" aria-modal="true" aria-labelledby="order-address-modal-title">
        <div className={styles.modalHeader}>
          <div className={styles.modalTitleGroup}>
            <h3 id="order-address-modal-title" className={styles.modalTitle}>Change Delivery Address</h3>
            <p className={styles.modalSubtitle}>Order #{order.orderNumber || order.id.slice(0, 8)}</p>
          </div>
          <button
            type="button"
            className={styles.closeIconBtn}
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        {errorMessage && (
          <div className={styles.errorBanner} role="alert">
            <AlertCircle size={16} />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.formGrid2}>
            <div className={styles.formGroup}>
              <label className={styles.label}>
                Full Name <span className={styles.requiredStar}>*</span>
              </label>
              <input
                type="text"
                className={styles.input}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Receiver full name"
                required
                disabled={isSaving}
              />
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label}>
                Mobile Number <span className={styles.requiredStar}>*</span>
              </label>
              <input
                type="tel"
                className={styles.input}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="10-digit number"
                maxLength={10}
                required
                disabled={isSaving}
              />
            </div>
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>
              Flat / House No. / Building / Street <span className={styles.requiredStar}>*</span>
            </label>
            <input
              type="text"
              className={styles.input}
              value={addressLine1}
              onChange={(e) => setAddressLine1(e.target.value)}
              placeholder="e.g. Flat 101, Galaxy Apartments"
              required
              disabled={isSaving}
            />
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>Area / Colony / Street / Landmark (Optional)</label>
            <input
              type="text"
              className={styles.input}
              value={addressLine2}
              onChange={(e) => setAddressLine2(e.target.value)}
              placeholder="e.g. Near City Mall"
              disabled={isSaving}
            />
          </div>

          <div className={styles.formGrid2}>
            <div className={styles.formGroup}>
              <label className={styles.label}>
                PIN Code <span className={styles.requiredStar}>*</span>
              </label>
              <div className={styles.inputWrapper}>
                <input
                  type="text"
                  className={styles.input}
                  value={postalCode}
                  onChange={(e) => handlePincodeChange(e.target.value)}
                  placeholder="6-digit PIN"
                  maxLength={6}
                  required
                  disabled={isSaving}
                />
                {isLookingUpPin && <Loader2 size={16} strokeWidth={1.5} className={styles.pincodeSpinner} />}
                {pinLookupSuccess && !isLookingUpPin && <CheckCircle size={16} strokeWidth={1.5} className={styles.pincodeSuccess} />}
              </div>
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label}>
                City <span className={styles.requiredStar}>*</span>
              </label>
              <input
                type="text"
                className={styles.input}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                required
                disabled={isSaving}
              />
            </div>
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>
              State <span className={styles.requiredStar}>*</span>
            </label>
            <input
              type="text"
              className={styles.input}
              value={state}
              onChange={(e) => setState(e.target.value)}
              placeholder="State"
              required
              disabled={isSaving}
            />
          </div>

          <div className={styles.modalFooter}>
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={onClose}
              disabled={isSaving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={styles.submitBtn}
              disabled={isSaving}
            >
              {isSaving ? (
                <>
                  <Loader2 size={16} strokeWidth={1.5} className={styles.pincodeSpinner} style={{ position: 'static' }} />
                  Updating...
                </>
              ) : (
                'Update Address'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
