'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Edit2, Eye, EyeOff, Link2, Plus, Trash2, Upload, X } from 'lucide-react';
import { apiClient, apiEndpoints } from '@/api';
import { useDialog } from '@/components/ui/DialogContext';
import { LoadingBlock } from '@/components/ui/Spinner';
import type { Category, HomeBanner } from '@/types';
import styles from './home-banners.module.css';

interface BannerDraft {
  id?: string;
  desktop_image_url: string;
  mobile_image_url: string;
  link_url: string;
  alt_text: string;
  is_active: boolean;
}

const EMPTY_DRAFT: BannerDraft = {
  desktop_image_url: '',
  mobile_image_url: '',
  link_url: '/shop',
  alt_text: '',
  is_active: true,
};

export default function HomeBannersPage() {
  const dialog = useDialog();
  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingDesktop, setUploadingDesktop] = useState(false);
  const [uploadingMobile, setUploadingMobile] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [draft, setDraft] = useState<BannerDraft>(EMPTY_DRAFT);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [bannersRes, categoriesRes] = await Promise.all([
        apiClient.get<{ data: HomeBanner[] }>('/admin/home-banners'),
        apiClient.get<{ data: Category[] }>('/categories'),
      ]);
      setBanners(Array.isArray(bannersRes?.data) ? bannersRes.data : []);
      setCategories(Array.isArray(categoriesRes?.data) ? categoriesRes.data : []);
    } catch (err: any) {
      dialog.error({ title: 'Load failed', message: err?.message || 'Could not load home banners' });
    } finally {
      setLoading(false);
    }
  }, [dialog]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenNew = () => {
    setDraft(EMPTY_DRAFT);
    setIsEditorOpen(true);
  };

  const handleOpenEdit = (banner: HomeBanner) => {
    setDraft({
      id: banner.id,
      desktop_image_url: banner.desktop_image_url || '',
      mobile_image_url: banner.mobile_image_url || '',
      link_url: banner.link_url || '/shop',
      alt_text: banner.alt_text || '',
      is_active: Boolean(banner.is_active),
    });
    setIsEditorOpen(true);
  };

  const handleUpload = async (file: File, target: 'desktop' | 'mobile') => {
    const isDesktop = target === 'desktop';
    const fieldName = isDesktop ? 'desktop_image_url' : 'mobile_image_url';
    if (isDesktop) setUploadingDesktop(true);
    else setUploadingMobile(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiClient.post<{ data?: { url?: string; urls?: string[] } }>(
        `${apiEndpoints.media}/upload`,
        formData,
        { params: { folder: 'home-banners', type: target } }
      );
      const uploadedUrl = res?.data?.urls?.[0] || res?.data?.url;
      if (!uploadedUrl) {
        throw new Error('Media server did not return an uploaded image URL');
      }

      setDraft((prev) => ({
        ...prev,
        [fieldName]: uploadedUrl,
      }));

      // If editing an existing banner, persist the newly uploaded media URL immediately
      // so refreshing the page never reverts back to the old banner.
      if (draft.id) {
        const updateRes = await apiClient.put<{ data: HomeBanner }>(`/admin/home-banners/${draft.id}`, {
          [fieldName]: uploadedUrl,
        });
        const updatedBanner = updateRes?.data;
        setBanners((prev) =>
          prev.map((b) =>
            b.id === draft.id
              ? (updatedBanner || { ...b, [fieldName]: uploadedUrl })
              : b
          )
        );
        dialog.success({
          title: 'Banner saved',
          message: `${isDesktop ? 'Desktop' : 'Mobile'} banner uploaded and saved.`,
        });
      }
    } catch (err: any) {
      dialog.error({ title: 'Upload failed', message: err?.message || 'Could not upload banner image' });
    } finally {
      if (isDesktop) setUploadingDesktop(false);
      else setUploadingMobile(false);
    }
  };

  const handleRemoveImage = async (target: 'desktop' | 'mobile') => {
    const isDesktop = target === 'desktop';
    const fieldName = isDesktop ? 'desktop_image_url' : 'mobile_image_url';
    const remainingOtherUrl = isDesktop ? draft.mobile_image_url.trim() : draft.desktop_image_url.trim();

    setDraft((prev) => ({ ...prev, [fieldName]: '' }));

    if (draft.id && remainingOtherUrl) {
      try {
        const updateRes = await apiClient.put<{ data: HomeBanner }>(`/admin/home-banners/${draft.id}`, {
          [fieldName]: null,
        });
        const updatedBanner = updateRes?.data;
        setBanners((prev) =>
          prev.map((b) =>
            b.id === draft.id ? (updatedBanner || { ...b, [fieldName]: null }) : b
          )
        );
      } catch (err: any) {
        dialog.error({ title: 'Update failed', message: err?.message || 'Could not remove banner image' });
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.desktop_image_url.trim() && !draft.mobile_image_url.trim()) {
      dialog.error({ title: 'Missing image', message: 'Upload at least one image (desktop or mobile).' });
      return;
    }
    if (!draft.link_url.trim()) {
      dialog.error({ title: 'Missing route', message: 'Enter a click link route (e.g. /shop).' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        desktop_image_url: draft.desktop_image_url.trim() || null,
        mobile_image_url: draft.mobile_image_url.trim() || null,
        link_url: draft.link_url.trim(),
        alt_text: draft.alt_text.trim() || null,
        is_active: draft.is_active,
        ...(draft.id ? {} : { sort_order: banners.length }),
      };

      if (draft.id) {
        await apiClient.put(`/admin/home-banners/${draft.id}`, payload);
      } else {
        await apiClient.post('/admin/home-banners', payload);
      }

      setIsEditorOpen(false);
      setDraft(EMPTY_DRAFT);
      await loadData();
      dialog.success({ title: 'Saved', message: 'Home banner saved successfully.' });
    } catch (err: any) {
      dialog.error({ title: 'Save failed', message: err?.message || 'Could not save home banner' });
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= banners.length || saving) return;

    const reordered = [...banners];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    const updates = reordered.map((b, idx) => ({ id: b.id, sort_order: idx }));
    setBanners(reordered.map((b, idx) => ({ ...b, sort_order: idx })));

    try {
      await apiClient.put('/admin/home-banners/reorder', { updates });
    } catch (err: any) {
      dialog.error({ title: 'Reorder failed', message: err?.message || 'Could not save banner order' });
      await loadData();
    }
  };

  const handleToggleActive = async (banner: HomeBanner) => {
    try {
      await apiClient.put(`/admin/home-banners/${banner.id}`, { is_active: !banner.is_active });
      setBanners((prev) =>
        prev.map((b) => (b.id === banner.id ? { ...b, is_active: !b.is_active } : b))
      );
    } catch (err: any) {
      dialog.error({ title: 'Update failed', message: err?.message || 'Could not toggle banner visibility' });
    }
  };

  const handleDelete = (banner: HomeBanner) => {
    dialog.confirm({
      title: 'Delete home banner?',
      message: `Remove this banner linking to "${banner.link_url}" from the homepage carousel?`,
      confirmText: 'Delete banner',
      onConfirm: async () => {
        try {
          await apiClient.delete(`/admin/home-banners/${banner.id}`);
          setBanners((prev) => prev.filter((b) => b.id !== banner.id));
          dialog.success({ title: 'Deleted', message: 'Home banner removed.' });
        } catch (err: any) {
          dialog.error({ title: 'Delete failed', message: err?.message || 'Could not delete home banner' });
        }
      },
    });
  };

  const quickRoutes = [
    { label: 'All Products', href: '/shop' },
    { label: 'About', href: '/about' },
    ...categories.slice(0, 6).map((c) => ({
      label: c.name,
      href: `/shop?category=${encodeURIComponent(c.slug)}`,
    })),
  ];

  return (
    <div className={styles.pageContainer}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.headerTitle}>Home Banners</h1>
          <p className={styles.headerSubtitle}>
            Manage independent desktop &amp; mobile homepage hero banners, click routes, and display order.
          </p>
        </div>
        <button type="button" className={styles.primaryBtn} onClick={handleOpenNew}>
          <Plus size={16} />
          <span>Add banner</span>
        </button>
      </div>

      {isEditorOpen && (
        <form className={styles.editorCard} onSubmit={handleSave}>
          <div className={styles.editorHeader}>
            <h2 className={styles.editorTitle}>{draft.id ? 'Edit home banner' : 'New home banner'}</h2>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setIsEditorOpen(false)}
              aria-label="Close editor"
            >
              <X size={16} />
            </button>
          </div>

          <div className={styles.uploadGrid}>
            <div className={styles.uploadBox}>
              <div className={styles.uploadBoxTitle}>
                <span>Desktop banner</span>
                <span className={styles.specTag}>1920 × 800 px (12:5)</span>
              </div>
              <div className={styles.uploadActions}>
                <label className={styles.secondaryBtn}>
                  <Upload size={14} />
                  <span>{uploadingDesktop ? 'Uploading...' : 'Upload desktop'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingDesktop}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) void handleUpload(file, 'desktop');
                    }}
                    style={{ display: 'none' }}
                  />
                </label>
                {draft.desktop_image_url && (
                  <button
                    type="button"
                    className={styles.dangerBtn}
                    onClick={() => void handleRemoveImage('desktop')}
                  >
                    Remove
                  </button>
                )}
              </div>
              <input
                type="url"
                className="form-input"
                placeholder="https://media.thedclub.com/..."
                value={draft.desktop_image_url}
                onChange={(e) => setDraft((p) => ({ ...p, desktop_image_url: e.target.value }))}
              />
              {draft.desktop_image_url && (
                <div className={styles.previewDesktop}>
                  <img src={draft.desktop_image_url} alt="Desktop preview" className={styles.previewImg} />
                </div>
              )}
            </div>

            <div className={styles.uploadBox}>
              <div className={styles.uploadBoxTitle}>
                <span>Mobile banner</span>
                <span className={styles.specTag}>1080 × 1350 px (4:5)</span>
              </div>
              <div className={styles.uploadActions}>
                <label className={styles.secondaryBtn}>
                  <Upload size={14} />
                  <span>{uploadingMobile ? 'Uploading...' : 'Upload mobile'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingMobile}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) void handleUpload(file, 'mobile');
                    }}
                    style={{ display: 'none' }}
                  />
                </label>
                {draft.mobile_image_url && (
                  <button
                    type="button"
                    className={styles.dangerBtn}
                    onClick={() => void handleRemoveImage('mobile')}
                  >
                    Remove
                  </button>
                )}
              </div>
              <input
                type="url"
                className="form-input"
                placeholder="https://media.thedclub.com/..."
                value={draft.mobile_image_url}
                onChange={(e) => setDraft((p) => ({ ...p, mobile_image_url: e.target.value }))}
              />
              {draft.mobile_image_url && (
                <div className={styles.previewMobile}>
                  <img src={draft.mobile_image_url} alt="Mobile preview" className={styles.previewImg} />
                </div>
              )}
            </div>
          </div>

          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>Click link route</label>
              <input
                type="text"
                className="form-input"
                placeholder="/shop?category=bras"
                value={draft.link_url}
                onChange={(e) => setDraft((p) => ({ ...p, link_url: e.target.value }))}
                required
              />
              <div className={styles.presetRow}>
                {quickRoutes.map((preset) => (
                  <button
                    key={preset.href}
                    type="button"
                    className={styles.presetChip}
                    onClick={() => setDraft((p) => ({ ...p, link_url: preset.href }))}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>Alt text (optional)</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Sticky Strapless Bra Summer Campaign"
                value={draft.alt_text}
                onChange={(e) => setDraft((p) => ({ ...p, alt_text: e.target.value }))}
              />
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginTop: '8px', fontSize: '0.85rem' }}>
                <input
                  type="checkbox"
                  checked={draft.is_active}
                  onChange={(e) => setDraft((p) => ({ ...p, is_active: e.target.checked }))}
                />
                <span>Active on storefront homepage</span>
              </label>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button type="button" className={styles.secondaryBtn} onClick={() => setIsEditorOpen(false)}>
              Cancel
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={saving || uploadingDesktop || uploadingMobile}>
              {saving ? 'Saving...' : draft.id ? 'Save changes' : 'Create banner'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <LoadingBlock text="Loading home banners..." size="lg" minHeight="260px" />
      ) : banners.length === 0 ? (
        <div className={styles.emptyState}>
          No home banners yet. Click <strong>Add banner</strong> to upload your first desktop &amp; mobile banner.
        </div>
      ) : (
        <div className={styles.bannerList}>
          {banners.map((banner, index) => (
            <div key={banner.id} className={styles.bannerRow}>
              <div className={styles.orderControls}>
                <button
                  type="button"
                  className={styles.iconBtn}
                  disabled={index === 0}
                  onClick={() => handleMove(index, -1)}
                  aria-label="Move banner up"
                >
                  <ArrowUp size={14} />
                </button>
                <span className={styles.orderNum}>#{index + 1}</span>
                <button
                  type="button"
                  className={styles.iconBtn}
                  disabled={index === banners.length - 1}
                  onClick={() => handleMove(index, 1)}
                  aria-label="Move banner down"
                >
                  <ArrowDown size={14} />
                </button>
              </div>

              <div className={styles.thumbDesktop}>
                {banner.desktop_image_url ? (
                  <img src={banner.desktop_image_url} alt={banner.alt_text || 'Desktop banner'} className={styles.previewImg} />
                ) : (
                  <span>No desktop</span>
                )}
              </div>

              <div className={styles.thumbMobile}>
                {banner.mobile_image_url ? (
                  <img src={banner.mobile_image_url} alt={banner.alt_text || 'Mobile banner'} className={styles.previewImg} />
                ) : (
                  <span>No mobile</span>
                )}
              </div>

              <div className={styles.bannerMeta}>
                {banner.alt_text && <div className={styles.altTextLabel}>{banner.alt_text}</div>}
                <div className={styles.routeBadge}>
                  <Link2 size={13} />
                  <span>{banner.link_url}</span>
                </div>
                <span className={`${styles.statusPill} ${banner.is_active ? styles.statusActive : styles.statusInactive}`}>
                  {banner.is_active ? 'Active' : 'Hidden'}
                </span>
              </div>

              <div className={styles.rowActions}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => handleToggleActive(banner)}
                  title={banner.is_active ? 'Hide banner' : 'Show banner'}
                >
                  {banner.is_active ? <EyeOff size={14} /> : <Eye size={14} />}
                  <span>{banner.is_active ? 'Hide' : 'Show'}</span>
                </button>
                <button type="button" className={styles.secondaryBtn} onClick={() => handleOpenEdit(banner)}>
                  <Edit2 size={14} />
                  <span>Edit</span>
                </button>
                <button type="button" className={styles.dangerBtn} onClick={() => handleDelete(banner)}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
