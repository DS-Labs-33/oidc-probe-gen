'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import type { Category } from '@dclub/types';
import { useServices } from '@/hooks/use-services';
import styles from './categories.module.css';

interface DeleteImpact {
  subcategoryCount: number;
  productCount: number;
  orphanedProductCount?: number;
}

interface DeleteCategoryModalProps {
  category: Category | null;
  onClose: () => void;
  onDeleted: (categoryId: string) => void;
}

export function DeleteCategoryModal({ category, onClose, onDeleted }: DeleteCategoryModalProps) {
  const { categoryService } = useServices();
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmName, setConfirmName] = useState('');
  const [impact, setImpact] = useState<DeleteImpact>({
    subcategoryCount: 0,
    productCount: 0,
  });

  useEffect(() => {
    if (!category) return;
    setDeleting(false);
    setErrorMessage(null);
    setConfirmName('');
    setImpact({
      subcategoryCount: category.subcategories?.length ?? 0,
      productCount: category.productCount ?? 0,
    });
  }, [category]);

  useEffect(() => {
    if (!category) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [category, deleting, onClose]);

  if (!category) return null;

  const requiresForceConfirm = impact.subcategoryCount > 0 || impact.productCount > 0;
  const isConfirmReady = !requiresForceConfirm || confirmName.trim() === category.name.trim();

  const handleConfirmDelete = async () => {
    if (!isConfirmReady || deleting) return;
    setDeleting(true);
    setErrorMessage(null);

    try {
      await categoryService.deleteCategory(category.id, { force: requiresForceConfirm });
      onDeleted(category.id);
    } catch (err: any) {
      if (err?.code === 'CATEGORY_IN_USE' && err?.details) {
        setImpact({
          subcategoryCount: Number(err.details.subcategoryCount) || 0,
          productCount: Number(err.details.productCount) || 0,
          orphanedProductCount: Number(err.details.orphanedProductCount) || 0,
        });
        setErrorMessage('This category is linked to active records. Type its exact name below to confirm deletion.');
      } else {
        setErrorMessage(err?.message || 'Failed to delete category');
      }
      setDeleting(false);
    }
  };

  return (
    <div
      className={styles.modalBackdrop}
      onClick={() => !deleting && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-category-title"
    >
      <div className={styles.modalPanel} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div className={styles.modalTitleRow}>
            <div className={styles.modalIconDanger}>
              <AlertTriangle size={16} strokeWidth={1.5} />
            </div>
            <h2 id="delete-category-title" className={styles.modalTitle}>
              Delete category
            </h2>
          </div>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={onClose}
            disabled={deleting}
            aria-label="Close modal"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className={styles.modalBody}>
          {requiresForceConfirm ? (
            <>
              <p className={styles.modalText}>
                Deleting <strong>{category.name}</strong> permanently removes this category from storefront navigation and cannot be undone.
              </p>

              <div className={styles.modalImpactBox}>
                <ul className={styles.modalImpactList}>
                  {impact.subcategoryCount > 0 && (
                    <li className="tabular-nums">
                      <strong>{impact.subcategoryCount}</strong> {impact.subcategoryCount === 1 ? 'subcategory' : 'subcategories'} will be deleted
                    </li>
                  )}
                  {impact.productCount > 0 && (
                    <li className="tabular-nums">
                      <strong>{impact.productCount}</strong> {impact.productCount === 1 ? 'product' : 'products'} will be unlinked from this category (products themselves are kept)
                    </li>
                  )}
                  {impact.orphanedProductCount !== undefined && impact.orphanedProductCount > 0 && (
                    <li className="tabular-nums">
                      <strong>{impact.orphanedProductCount}</strong> {impact.orphanedProductCount === 1 ? 'product has' : 'products have'} no other assigned category
                    </li>
                  )}
                </ul>
              </div>

              <div>
                <label className="form-label" htmlFor="delete-category-confirm-input">
                  Type <span className={styles.slugToken}>{category.name}</span> to confirm
                </label>
                <input
                  id="delete-category-confirm-input"
                  type="text"
                  className="form-input"
                  value={confirmName}
                  onChange={(e) => setConfirmName(e.target.value)}
                  placeholder={category.name}
                  disabled={deleting}
                  autoFocus
                />
              </div>
            </>
          ) : (
            <p className={styles.modalText}>
              Delete <strong>{category.name}</strong> (<span className={styles.slugToken}>{category.slug}</span>)? It has no subcategories or linked products. This action cannot be undone.
            </p>
          )}

          {errorMessage && <div className={styles.modalError}>{errorMessage}</div>}
        </div>

        <div className={styles.modalFooter}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={onClose}
            disabled={deleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${styles.btnDanger}`}
            onClick={handleConfirmDelete}
            disabled={!isConfirmReady || deleting}
          >
            <Trash2 size={14} strokeWidth={1.5} />
            <span>{deleting ? 'Deleting...' : 'Delete category'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
