'use client';

import React, { useState, useEffect } from 'react';
import type { Address } from '@dclub/types';
import { lookupPincode } from '@dclub/utils';
import { Home, Briefcase, MapPin, Loader2, CheckCircle, X, AlertCircle } from 'lucide-react';
import { useSessionStore } from '../../store';
import styles from './AddressModal.module.css';

export interface AddressModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (address: Address) => void;
  addressToEdit?: Address | null;
}

export function AddressModal({
  isOpen,
  onClose,
  onSuccess,
  addressToEdit,
}: AddressModalProps) {
  const session = useSessionStore();

  const [addressTag, setAddressTag] = useState<'HOME' | 'WORK' | 'OTHER'>('HOME');
  const [addrFirstName, setAddrFirstName] = useState('');
  const [addrLastName, setAddrLastName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrAltPhone, setAddrAltPhone] = useState('');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrLine2, setAddrLine2] = useState('');
  const [addrLandmark, setAddrLandmark] = useState('');
  const [addrPincode, setAddrPincode] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrIsDefault, setAddrIsDefault] = useState(false);

  const [isLookingUpPin, setIsLookingUpPin] = useState(false);
  const [pinLookupSuccess, setPinLookupSuccess] = useState(false);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);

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
      if (e.key === 'Escape' && !addressSaving) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, addressSaving]);

  // Reset or initialize form data when modal opens
  useEffect(() => {
    if (!isOpen) return;

    if (addressToEdit) {
      setAddressTag((addressToEdit.tag as any) || 'HOME');
      setAddrFirstName(addressToEdit.firstName || (addressToEdit.fullName ? addressToEdit.fullName.split(' ')[0] : ''));
      setAddrLastName(addressToEdit.lastName || (addressToEdit.fullName ? addressToEdit.fullName.split(' ').slice(1).join(' ') : ''));
      setAddrPhone(addressToEdit.phone ? addressToEdit.phone.replace('+91', '') : '');
      setAddrAltPhone(addressToEdit.alternativePhone || '');
      setAddrLine1(addressToEdit.addressLine1 || (addressToEdit as any).line1 || '');
      setAddrLine2(addressToEdit.addressLine2 || (addressToEdit as any).line2 || '');
      setAddrLandmark(addressToEdit.landmark || '');
      setAddrPincode(addressToEdit.postalCode || '');
      setAddrCity(addressToEdit.city || '');
      setAddrState(addressToEdit.state || (addressToEdit as any).region || '');
      setAddrIsDefault(!!addressToEdit.isDefault);
    } else {
      setAddressTag('HOME');
      setAddrFirstName(session.user?.firstName || '');
      setAddrLastName(session.user?.lastName || '');
      setAddrPhone(session.user?.phone ? session.user.phone.replace('+91', '') : '');
      setAddrAltPhone('');
      setAddrLine1('');
      setAddrLine2('');
      setAddrLandmark('');
      setAddrPincode('');
      setAddrCity('');
      setAddrState('');
      setAddrIsDefault((session.user?.addresses || []).length === 0);
    }
    setPinLookupSuccess(false);
    setAddressError(null);
  }, [isOpen, addressToEdit, session.user]);

  const handlePincodeChange = async (val: string) => {
    const cleaned = val.replace(/\D/g, '').slice(0, 6);
    setAddrPincode(cleaned);
    setPinLookupSuccess(false);

    if (cleaned.length === 6) {
      setIsLookingUpPin(true);
      try {
        const loc = await lookupPincode(cleaned);
        if (loc) {
          setAddrCity(loc.city);
          setAddrState(loc.state);
          setPinLookupSuccess(true);
        }
      } catch {
        // Silent error
      } finally {
        setIsLookingUpPin(false);
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddressError(null);

    if (!addrFirstName.trim()) {
      setAddressError('Please enter first name');
      return;
    }
    if (!addrLastName.trim()) {
      setAddressError('Please enter last name');
      return;
    }
    const cleanPhone = addrPhone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setAddressError('Please enter a valid 10-digit mobile number');
      return;
    }
    if (!addrLine1.trim() || addrLine1.trim().length < 3) {
      setAddressError('Please enter house / flat / street address (min 3 characters)');
      return;
    }
    if (!addrLine2.trim() || addrLine2.trim().length < 2) {
      setAddressError('Area / Colony / Sector is required');
      return;
    }
    if (!addrLandmark.trim() || addrLandmark.trim().length < 2) {
      setAddressError('Landmark is required');
      return;
    }
    const cleanPin = addrPincode.replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      setAddressError('Please enter a valid 6-digit PIN code');
      return;
    }
    if (!addrCity.trim()) {
      setAddressError('City is required');
      return;
    }
    if (!addrState.trim()) {
      setAddressError('State is required');
      return;
    }

    try {
      setAddressSaving(true);
      const payload = {
        tag: addressTag,
        isDefault: addrIsDefault,
        firstName: addrFirstName.trim(),
        lastName: addrLastName.trim(),
        phone: cleanPhone,
        alternativePhone: addrAltPhone.trim() || undefined,
        addressLine1: addrLine1.trim(),
        addressLine2: addrLine2.trim(),
        landmark: addrLandmark.trim(),
        city: addrCity.trim(),
        state: addrState.trim(),
        postalCode: cleanPin,
        country: 'India',
      };

      let result: Address;
      if (addressToEdit?.id) {
        result = await session.updateAddress(addressToEdit.id, payload);
      } else {
        result = await session.addAddress(payload);
      }

      onSuccess?.(result);
      onClose();
    } catch (err: any) {
      setAddressError(err?.message || 'Failed to save address. Please try again.');
    } finally {
      setAddressSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className={styles.modalOverlay}
      onClick={(e) => {
        if (e.target === e.currentTarget && !addressSaving) {
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="address-modal-title"
    >
      <div className={styles.modalContent}>
        <div className={styles.modalHeader}>
          <h3 id="address-modal-title" className={styles.modalTitle}>
            {addressToEdit ? 'Edit Address Preset' : 'Add New Delivery Address'}
          </h3>
          <button
            type="button"
            className={styles.closeIconBtn}
            onClick={onClose}
            disabled={addressSaving}
            aria-label="Close dialog"
          >
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>

        {addressError && (
          <div className={styles.errorBanner}>
            <AlertCircle size={16} strokeWidth={1.5} />
            <span>{addressError}</span>
          </div>
        )}

        <form onSubmit={handleSave}>
          {/* Tag Selection */}
          <div className={styles.formGroup}>
            <label className={styles.label}>Address Label / Tag</label>
            <div className={styles.tagSelector}>
              {(['HOME', 'WORK', 'OTHER'] as const).map((tagOption) => (
                <button
                  key={tagOption}
                  type="button"
                  className={`${styles.tagBtn} ${addressTag === tagOption ? styles.tagBtnActive : ''}`}
                  onClick={() => setAddressTag(tagOption)}
                >
                  {tagOption === 'HOME' && <Home size={14} strokeWidth={1.5} />}
                  {tagOption === 'WORK' && <Briefcase size={14} strokeWidth={1.5} />}
                  {tagOption === 'OTHER' && <MapPin size={14} strokeWidth={1.5} />}
                  <span>{tagOption === 'HOME' ? 'Home' : tagOption === 'WORK' ? 'Work' : 'Other'}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={`${styles.formGrid} ${styles.formGrid2}`}>
            <div className={styles.formGroup}>
              <label className={styles.label}>
                First Name <span className={styles.requiredStar}>*</span>
              </label>
              <input
                type="text"
                className={styles.input}
                value={addrFirstName}
                onChange={(e) => setAddrFirstName(e.target.value)}
                placeholder="e.g. Priya"
                required
              />
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label}>Last Name</label>
              <input
                type="text"
                className={styles.input}
                value={addrLastName}
                onChange={(e) => setAddrLastName(e.target.value)}
                placeholder="e.g. Sharma"
              />
            </div>
          </div>

          <div className={`${styles.formGrid} ${styles.formGrid2}`}>
            <div className={styles.formGroup}>
              <label className={styles.label}>
                10-Digit Mobile <span className={styles.requiredStar}>*</span>
              </label>
              <input
                type="tel"
                maxLength={10}
                className={styles.input}
                value={addrPhone}
                onChange={(e) => setAddrPhone(e.target.value)}
                placeholder="9876543210"
                required
              />
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label}>Alternative Phone (Optional)</label>
              <input
                type="tel"
                maxLength={10}
                className={styles.input}
                value={addrAltPhone}
                onChange={(e) => setAddrAltPhone(e.target.value)}
                placeholder="Secondary mobile"
              />
            </div>
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>
              House / Flat / Building / Street <span className={styles.requiredStar}>*</span>
            </label>
            <input
              type="text"
              className={styles.input}
              value={addrLine1}
              onChange={(e) => setAddrLine1(e.target.value)}
              placeholder="Flat 304, Emerald Heights, MG Road"
              required
            />
          </div>

          <div className={`${styles.formGrid} ${styles.formGrid2}`}>
            <div className={styles.formGroup}>
              <label className={styles.label}>
                Area / Colony / Sector <span className={styles.requiredStar}>*</span>
              </label>
              <input
                type="text"
                className={styles.input}
                value={addrLine2}
                onChange={(e) => setAddrLine2(e.target.value)}
                placeholder="e.g. Andheri West"
                required
              />
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label}>
                Landmark <span className={styles.requiredStar}>*</span>
              </label>
              <input
                type="text"
                className={styles.input}
                value={addrLandmark}
                onChange={(e) => setAddrLandmark(e.target.value)}
                placeholder="Near City Mall"
                required
              />
            </div>
          </div>

          <div className={`${styles.formGrid} ${styles.formGrid2}`}>
            <div className={styles.formGroup}>
              <label className={styles.label}>
                PIN Code <span className={styles.requiredStar}>*</span>
              </label>
              <input
                type="text"
                maxLength={6}
                className={styles.input}
                value={addrPincode}
                onChange={(e) => handlePincodeChange(e.target.value)}
                placeholder="e.g. 400053"
                required
              />
              {isLookingUpPin && (
                <div className={styles.pincodeInfo}>
                  <Loader2 size={14} strokeWidth={1.5} className="animate-spin" /> Detecting city and state...
                </div>
              )}
              {pinLookupSuccess && (
                <div className={styles.pincodeInfo}>
                  <CheckCircle size={14} strokeWidth={1.5} /> Auto-detected: {addrCity}, {addrState}
                </div>
              )}
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label}>
                City <span className={styles.requiredStar}>*</span>
              </label>
              <input
                type="text"
                className={styles.input}
                value={addrCity}
                onChange={(e) => setAddrCity(e.target.value)}
                placeholder="e.g. Mumbai"
                required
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
              value={addrState}
              onChange={(e) => setAddrState(e.target.value)}
              placeholder="e.g. Maharashtra"
              required
            />
          </div>

          <label className={styles.checkboxContainer}>
            <input
              type="checkbox"
              className={styles.checkboxInput}
              checked={addrIsDefault}
              onChange={(e) => setAddrIsDefault(e.target.checked)}
            />
            <span>Set as default delivery address</span>
          </label>

          <div className={styles.modalActions}>
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={onClose}
              disabled={addressSaving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={styles.submitBtn}
              disabled={addressSaving}
            >
              {addressSaving ? (
                <>
                  <Loader2 size={16} strokeWidth={1.5} className="animate-spin" /> Saving...
                </>
              ) : addressToEdit ? (
                'Save Changes'
              ) : (
                'Save Delivery Address'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
