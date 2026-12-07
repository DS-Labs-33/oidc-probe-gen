'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Trash2, Upload } from 'lucide-react';
import { useDialog } from '@/components/ui/DialogContext';
import { useFormSafety } from '@/components/ui/FormSafetyContext';
import { useServices } from '@/hooks/use-services';
import { FormSection, FormField, FormGrid } from '@/components/forms';
import type { Category } from '@dclub/types';
import { DeleteCategoryModal } from './DeleteCategoryModal';
import styles from './categories.module.css';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

export function CategoryForm({ initialData }: { initialData?: Category }) {
  const router = useRouter();
  const dialog = useDialog();
  const { categoryService } = useServices();
  const [loading, setLoading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const { checkUnsavedChanges, setIsDirty, registerActiveForm, unregisterActiveForm } = useFormSafety();

  const [formData, setFormData] = useState({
    name: initialData?.name || '',
    slug: initialData?.slug || '',
    description: initialData?.description || '',
    image_url: initialData?.image_url || '',
  });

  const initialFormDataRef = useRef(formData);

  useEffect(() => {
    const isChanged = JSON.stringify(formData) !== JSON.stringify(initialFormDataRef.current);
    setIsDirty(isChanged);
  }, [formData, setIsDirty]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      const updates: Record<string, string> = { [name]: value };
      if (name === 'name' && !initialData?.id) {
        updates.slug = slugify(value);
      }
      return { ...prev, ...updates };
    });
  };

  const handleFileUpload = async (file: File) => {
    setUploadingImage(true);
    try {
      const categoryIdentifier = initialData?.slug || formData.slug || initialData?.id;
      const urls = await categoryService.uploadCategoryImage(file, 'image', categoryIdentifier);
      const uploadedUrl = urls?.[0];
      if (!uploadedUrl) {
        throw new Error('Media server did not return an uploaded image URL');
      }

      setFormData((prev) => ({ ...prev, image_url: uploadedUrl }));

      if (initialData?.id) {
        await categoryService.updateCategory(initialData.id, { image_url: uploadedUrl });
        initialFormDataRef.current = { ...initialFormDataRef.current, image_url: uploadedUrl };
        router.refresh();
        dialog.success({ title: 'Image saved', message: 'Category image uploaded and saved.' });
      }
    } catch (err: any) {
      dialog.error({ title: 'Upload failed', message: err?.message || 'Could not upload image' });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = useCallback(async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (loading) return;
    setLoading(true);

    try {
      const payload: Record<string, any> = {
        ...formData,
      };
      if (!payload.slug) delete payload.slug;
      if (!payload.image_url) payload.image_url = null;
      if (!payload.description) payload.description = null;

      if (initialData?.id) {
        await categoryService.updateCategory(initialData.id, payload);
      } else {
        await categoryService.createCategory(payload);
      }

      setIsDirty(false);
      router.push('/categories');
      router.refresh();
      dialog.success({ title: 'Category saved', message: `"${formData.name.trim()}" is up to date` });
    } catch (err: any) {
      dialog.error({ title: 'Save failed', message: err?.message || 'Could not save category' });
      setLoading(false);
    }
  }, [formData, initialData, categoryService, setIsDirty, router, dialog, loading]);

  const saveRef = useRef(handleSubmit);
  saveRef.current = handleSubmit;

  useEffect(() => {
    registerActiveForm(async () => {
      await saveRef.current();
    });
    return () => unregisterActiveForm();
  }, [registerActiveForm, unregisterActiveForm]);

  const handleCancel = () => {
    checkUnsavedChanges(() => {
      router.push('/categories');
    });
  };

  const handleCategoryDeleted = () => {
    const deletedName = initialData?.name || formData.name || 'Category';
    setShowDeleteModal(false);
    setIsDirty(false);
    router.push('/categories');
    router.refresh();
    dialog.success({
      title: 'Category deleted',
      message: `Removed "${deletedName}"`,
    });
  };

  return (
    <div>
      <div className="page-header">
        <div className={styles.headerLeft}>
          <button
            type="button"
            className={styles.backBtn}
            onClick={handleCancel}
            title="Back to Categories"
            aria-label="Back to Categories"
          >
            <ArrowLeft size={16} strokeWidth={1.5} />
          </button>
          <div>
            <h1 className="page-title">
              {initialData ? `Edit ${initialData.name}` : 'New category'}
            </h1>
            <p className="page-subtitle">
              {initialData
                ? 'Update category details and storefront campaign banners'
                : 'Add a storefront category with navigation slug and campaign banners'}
            </p>
          </div>
        </div>

        <div className={styles.headerActions}>
          <button type="button" onClick={handleCancel} className="btn btn-outline" disabled={loading}>
            Cancel
          </button>
          <button type="submit" form="category-editor-form" className="btn btn-primary" disabled={loading}>
            {loading ? 'Saving...' : initialData ? 'Save changes' : 'Create category'}
          </button>
        </div>
      </div>

      <div className="page-container">
        <form id="category-editor-form" onSubmit={handleSubmit} className={styles.formStack}>
          <FormSection title="Basic info">
            <div className={styles.fieldStack}>
              <FormGrid columns={2}>
                <FormField label="Name" required>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    className="form-input"
                    required
                    placeholder="Maternity Bra"
                  />
                </FormField>

                <FormField label="Slug" hint="URL identifier, auto-generated on creation if blank">
                  <input
                    type="text"
                    name="slug"
                    value={formData.slug}
                    onChange={handleChange}
                    className="form-input font-mono"
                    placeholder="maternity-bra"
                  />
                </FormField>
              </FormGrid>

              <FormField label="Description">
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  className={`form-input ${styles.textareaInput}`}
                  rows={3}
                  placeholder="Short overview for this category"
                />
              </FormField>
            </div>
          </FormSection>

          <FormSection
            title="Category image"
            description="Single portrait image shown on storefront collection cards (matches product image ratio)"
          >
            <div className={styles.fieldStack}>
              <div className={styles.specGrid} style={{ gridTemplateColumns: '1fr' }}>
                <div>
                  <div className={styles.specItemTitleRow}>
                    <span className={styles.specItemTitle}>Category thumbnail</span>
                    <span className={styles.specBadge}>900 × 1200 px</span>
                  </div>
                  <p className={styles.specItemMeta}>
                    3:4 portrait (same as product images) &middot; WebP or JPG under 250 KB
                  </p>
                </div>
              </div>

              <FormGrid columns={1}>
                <FormField label="Category image" hint="Recommended 900 × 1200 px (3:4 portrait)">
                  <div className={styles.uploadColumn}>
                    <div className={styles.uploadControls}>
                      <label className={styles.uploadLabel}>
                        <Upload size={14} strokeWidth={1.5} />
                        <span>{uploadingImage ? 'Uploading...' : 'Upload image'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingImage}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) void handleFileUpload(file);
                          }}
                          style={{ display: 'none' }}
                        />
                      </label>
                      {formData.image_url && (
                        <button
                          type="button"
                          className={styles.dangerActionBtn}
                          onClick={() => setFormData((p) => ({ ...p, image_url: '' }))}
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    <input
                      type="url"
                      name="image_url"
                      value={formData.image_url}
                      onChange={handleChange}
                      className="form-input"
                      placeholder="https://media.thedclub.com/..."
                    />

                    {formData.image_url && (
                      <div className={styles.bannerPreviewMobile} style={{ maxWidth: '180px', aspectRatio: '3 / 4' }}>
                        <img
                          src={formData.image_url}
                          alt="Category preview"
                          className={styles.bannerPreviewImg}
                        />
                        <span className={styles.bannerPreviewTag}>3:4</span>
                      </div>
                    )}
                  </div>
                </FormField>
              </FormGrid>
            </div>
          </FormSection>

          {initialData?.id && (
            <FormSection title="Delete category">
              <div className={styles.dangerZoneBox}>
                <div className={styles.dangerZoneCopy}>
                  <p className={styles.dangerZoneTitle}>Remove {initialData.name}</p>
                  <p className={styles.dangerZoneMeta}>
                    Deletes this category and any subcategories under it. Linked products stay in your catalog.
                  </p>
                </div>
                <button
                  type="button"
                  className={`btn ${styles.btnDanger}`}
                  onClick={() => setShowDeleteModal(true)}
                  disabled={loading}
                >
                  <Trash2 size={14} strokeWidth={1.5} />
                  <span>Delete category</span>
                </button>
              </div>
            </FormSection>
          )}
        </form>
      </div>

      {initialData?.id && (
        <DeleteCategoryModal
          category={showDeleteModal ? initialData : null}
          onClose={() => setShowDeleteModal(false)}
          onDeleted={handleCategoryDeleted}
        />
      )}
    </div>
  );
}
