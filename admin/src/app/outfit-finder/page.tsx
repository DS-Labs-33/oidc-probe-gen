'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { apiClient } from '@/api';
import { useDialog } from '@/components/ui/DialogContext';
import { useFormSafety } from '@/components/ui/FormSafetyContext';
import { LoadingBlock } from '@/components/ui/Spinner';
import type { Category } from '@/types';
import styles from './outfit-finder.module.css';

interface OutfitOptionDraft {
  id: string;
  chipLabel: string;
  categorySlug: string;
}

const DEFAULT_HERO_HEADLINE = 'Feels like nothing. Supports like everything.';
const DEFAULT_HERO_SUBTITLE =
  'Bras, panties and shapewear for backless dresses, fitted kurtas and pregnancy. Packed in plain boxes and delivered across India.';
const DEFAULT_TITLE = 'What are you wearing it under?';

const DEFAULT_OPTIONS: OutfitOptionDraft[] = [
  { id: 'backless', chipLabel: 'Backless dress', categorySlug: 'sticky-strapless-bra' },
  { id: 'kurta', chipLabel: 'Fitted kurta', categorySlug: 'seamless' },
  { id: 'dress', chipLabel: 'Dress or skirt', categorySlug: 'regular-panties' },
  { id: 'pregnancy', chipLabel: 'Pregnancy', categorySlug: 'maternity-bra' },
  { id: 'swim-gym', chipLabel: 'Swimwear or gym', categorySlug: 'women-s-pads-enhancers' },
  { id: 'straps', chipLabel: 'Visible straps', categorySlug: 'lingerie' },
];

const MAX_OPTIONS = 8;

function makeOptionId(label: string, existingIds: Set<string>): string {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'outfit';
  let candidate = base;
  let counter = 2;
  while (existingIds.has(candidate)) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

export default function OutfitFinderAdminPage() {
  const dialog = useDialog();
  const { setIsDirty } = useFormSafety();

  const [heroHeadline, setHeroHeadline] = useState(DEFAULT_HERO_HEADLINE);
  const [heroSubtitle, setHeroSubtitle] = useState(DEFAULT_HERO_SUBTITLE);
  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [options, setOptions] = useState<OutfitOptionDraft[]>(DEFAULT_OPTIONS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [previewId, setPreviewId] = useState<string>(DEFAULT_OPTIONS[0].id);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const categoryBySlug = useMemo(() => {
    const map = new Map<string, Category>();
    for (const cat of categories) {
      map.set(cat.slug, cat);
    }
    return map;
  }, [categories]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [settingsRes, categoriesRes] = await Promise.all([
        apiClient.get<{ data: Record<string, any> }>('/admin/settings'),
        apiClient.get<{ data: Category[] }>('/categories'),
      ]);

      const loadedCategories = Array.isArray(categoriesRes?.data) ? categoriesRes.data : [];
      setCategories(loadedCategories);

      const rawHeadline = settingsRes?.data?.hero_headline;
      setHeroHeadline(
        typeof rawHeadline === 'string' && rawHeadline.trim()
          ? rawHeadline.trim()
          : DEFAULT_HERO_HEADLINE
      );

      const rawSubtitle = settingsRes?.data?.hero_subtitle;
      setHeroSubtitle(
        typeof rawSubtitle === 'string' && rawSubtitle.trim()
          ? rawSubtitle.trim()
          : DEFAULT_HERO_SUBTITLE
      );

      const rawTitle = settingsRes?.data?.outfit_finder_title;
      setTitle(typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim() : DEFAULT_TITLE);

      const rawOptions = settingsRes?.data?.outfit_finder_options;
      if (Array.isArray(rawOptions) && rawOptions.length > 0) {
        const normalized: OutfitOptionDraft[] = rawOptions.map((item: any, idx: number) => ({
          id: typeof item?.id === 'string' && item.id.trim() ? item.id.trim() : `option-${idx + 1}`,
          chipLabel: typeof item?.chipLabel === 'string' ? item.chipLabel : '',
          categorySlug:
            typeof item?.categorySlug === 'string'
              ? item.categorySlug
              : typeof item?.targetCategorySlug === 'string'
              ? item.targetCategorySlug
              : Array.isArray(item?.targetSlugs) && typeof item.targetSlugs[0] === 'string'
              ? item.targetSlugs[0]
              : loadedCategories[0]?.slug || '',
        }));
        setOptions(normalized);
        setPreviewId(normalized[0]?.id || '');
      } else {
        setOptions(DEFAULT_OPTIONS);
        setPreviewId(DEFAULT_OPTIONS[0].id);
      }
      setIsDirty(false);
    } catch (err: any) {
      dialog.error({
        title: 'Failed to load Outfit Finder settings',
        message: err?.message || 'Could not load current configuration.',
      });
    } finally {
      setLoading(false);
    }
  }, [dialog, setIsDirty]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateOption = (index: number, patch: Partial<OutfitOptionDraft>) => {
    setOptions((prev) =>
      prev.map((opt, idx) => (idx === index ? { ...opt, ...patch } : opt))
    );
    setIsDirty(true);
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= options.length) return;
    setOptions((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setIsDirty(true);
  };

  const handleAddOption = () => {
    if (options.length >= MAX_OPTIONS) return;
    const existingIds = new Set(options.map((o) => o.id));
    const newId = makeOptionId('new-outfit', existingIds);
    const nextOption: OutfitOptionDraft = {
      id: newId,
      chipLabel: '',
      categorySlug: categories[0]?.slug || '',
    };
    setOptions((prev) => [...prev, nextOption]);
    setPreviewId(newId);
    setIsDirty(true);
  };

  const handleDeleteOption = (index: number) => {
    if (options.length <= 1) return;
    const removedId = options[index]?.id;
    const next = options.filter((_, idx) => idx !== index);
    setOptions(next);
    if (previewId === removedId) {
      setPreviewId(next[0]?.id || '');
    }
    setIsDirty(true);
  };

  const handleResetDefaults = () => {
    setHeroHeadline(DEFAULT_HERO_HEADLINE);
    setHeroSubtitle(DEFAULT_HERO_SUBTITLE);
    setTitle(DEFAULT_TITLE);
    setOptions(DEFAULT_OPTIONS);
    setPreviewId(DEFAULT_OPTIONS[0].id);
    setIsDirty(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanHeadline = heroHeadline.trim();
    if (!cleanHeadline) {
      dialog.error({ title: 'Missing hero headline', message: 'Please enter a hero headline.' });
      return;
    }

    const cleanSubtitle = heroSubtitle.trim();
    if (!cleanSubtitle) {
      dialog.error({
        title: 'Missing hero description',
        message: 'Please enter a hero description.',
      });
      return;
    }

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      dialog.error({ title: 'Missing heading', message: 'Please enter a card heading.' });
      return;
    }

    for (let i = 0; i < options.length; i += 1) {
      const opt = options[i];
      if (!opt.chipLabel.trim()) {
        dialog.error({
          title: `Missing outfit name (#${i + 1})`,
          message: 'Please enter an outfit label for every option.',
        });
        return;
      }
      if (!opt.categorySlug.trim()) {
        dialog.error({
          title: `Missing category (#${i + 1})`,
          message: `Please select a recommended category for "${opt.chipLabel.trim()}".`,
        });
        return;
      }
    }

    setSaving(true);
    try {
      const payloadOptions = options.map((opt) => ({
        id: opt.id,
        chipLabel: opt.chipLabel.trim(),
        categorySlug: opt.categorySlug.trim(),
      }));

      await apiClient.put('/admin/settings', {
        hero_headline: cleanHeadline,
        hero_subtitle: cleanSubtitle,
        outfit_finder_title: cleanTitle,
        outfit_finder_options: payloadOptions,
      });

      setIsDirty(false);
      dialog.success({
        title: 'Homepage Hero Updated',
        message: 'Hero texts and outfit options have been saved and are live on the homepage.',
      });
    } catch (err: any) {
      dialog.error({
        title: 'Save failed',
        message: err?.message || 'Could not save Outfit Finder configuration.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingBlock text="Loading Outfit Finder settings..." size="lg" minHeight="360px" />;
  }

  const activePreview = options.find((opt) => opt.id === previewId) || options[0];
  const activePreviewCategory = activePreview
    ? categoryBySlug.get(activePreview.categorySlug)
    : undefined;

  return (
    <form className={styles.pageContainer} onSubmit={handleSave}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.headerTitle}>Homepage Hero &amp; Outfit Finder</h1>
          <p className={styles.headerSubtitle}>
            Edit the homepage hero headline, description, and outfit finder options.
          </p>
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={handleResetDefaults}
            disabled={saving}
          >
            <RotateCcw size={15} />
            Restore Defaults
          </button>
          <button type="submit" className={styles.primaryBtn} disabled={saving}>
            <Save size={15} />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      <div className={styles.layoutGrid}>
        <div className={styles.editorColumn}>
          <div className={styles.card}>
            <h2 className={styles.sectionTitle}>Hero Texts</h2>
            <div className={styles.fieldGroup}>
              <label htmlFor="hero-headline" className={styles.fieldLabel}>
                Hero Headline
              </label>
              <input
                id="hero-headline"
                type="text"
                maxLength={160}
                className={styles.input}
                value={heroHeadline}
                onChange={(e) => {
                  setHeroHeadline(e.target.value);
                  setIsDirty(true);
                }}
                placeholder={DEFAULT_HERO_HEADLINE}
              />
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor="hero-subtitle" className={styles.fieldLabel}>
                Hero Description
              </label>
              <textarea
                id="hero-subtitle"
                rows={3}
                maxLength={400}
                className={styles.textarea}
                value={heroSubtitle}
                onChange={(e) => {
                  setHeroSubtitle(e.target.value);
                  setIsDirty(true);
                }}
                placeholder={DEFAULT_HERO_SUBTITLE}
              />
            </div>
          </div>

          <div className={styles.card}>
            <div className={styles.fieldGroup}>
              <label htmlFor="outfit-finder-title" className={styles.fieldLabel}>
                Card Heading
              </label>
              <input
                id="outfit-finder-title"
                type="text"
                maxLength={120}
                className={styles.input}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="What are you wearing it under?"
              />
            </div>
          </div>

          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>
              Outfits ({options.length}/{MAX_OPTIONS})
            </h2>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={handleAddOption}
              disabled={options.length >= MAX_OPTIONS || saving}
            >
              <Plus size={15} />
              Add Outfit
            </button>
          </div>

          {options.map((option, index) => {
            const matchedCat = categoryBySlug.get(option.categorySlug);
            return (
              <div key={option.id} className={styles.optionCard}>
                <div className={styles.optionHeader}>
                  <div className={styles.optionBadge}>
                    <span className={styles.optionIndex}>{index + 1}</span>
                    <span>{option.chipLabel || 'New outfit'}</span>
                  </div>

                  <div className={styles.optionActions}>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      title="Move up"
                      onClick={() => handleMove(index, -1)}
                      disabled={index === 0 || saving}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      title="Move down"
                      onClick={() => handleMove(index, 1)}
                      disabled={index === options.length - 1 || saving}
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      className={styles.dangerBtn}
                      onClick={() => handleDeleteOption(index)}
                      disabled={options.length <= 1 || saving}
                    >
                      <Trash2 size={14} />
                      Remove
                    </button>
                  </div>
                </div>

                <div className={styles.fieldsGrid}>
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Outfit Name</label>
                    <input
                      type="text"
                      maxLength={40}
                      className={styles.input}
                      value={option.chipLabel}
                      onChange={(e) => updateOption(index, { chipLabel: e.target.value })}
                      placeholder="e.g. Backless dress"
                    />
                  </div>

                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Recommended Category</label>
                    <select
                      className={styles.select}
                      value={option.categorySlug}
                      onChange={(e) => updateOption(index, { categorySlug: e.target.value })}
                    >
                      <option value="">Select a category...</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.slug}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {matchedCat && (
                  <div className={styles.categoryNote}>
                    <strong>{matchedCat.name}:</strong>{' '}
                    {matchedCat.description?.trim()
                      ? matchedCat.description
                      : 'No category description set yet (you can add one in Categories).'}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className={styles.previewColumn}>
          <div className={styles.card}>
            <h2 className={styles.sectionTitle}>Live Preview</h2>
            <div className={styles.heroPreviewBox}>
              <h3 className={styles.heroPreviewHeadline}>
                {heroHeadline || DEFAULT_HERO_HEADLINE}
              </h3>
              <p className={styles.heroPreviewSubtitle}>
                {heroSubtitle || DEFAULT_HERO_SUBTITLE}
              </p>
            </div>
            <div className={styles.previewCanvas}>
              <div className={styles.previewCard}>
                <div className={styles.previewEyebrow}>Fit guide</div>
                <h3 className={styles.previewTitle}>{title || DEFAULT_TITLE}</h3>

                <div className={styles.previewChips}>
                  {options.map((opt) => {
                    const isSelected = opt.id === activePreview?.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={`${styles.previewChip} ${isSelected ? styles.previewChipActive : ''}`}
                        onClick={() => setPreviewId(opt.id)}
                      >
                        {opt.chipLabel || 'New outfit'}
                      </button>
                    );
                  })}
                </div>

                {activePreview && (
                  <div className={styles.previewAnswer}>
                    <h4 className={styles.previewAnswerTitle}>
                      {activePreviewCategory?.name || 'Select a category'}
                    </h4>
                    <p className={styles.previewAnswerBody}>
                      {activePreviewCategory?.description?.trim() ||
                        (activePreviewCategory
                          ? `Explore our ${activePreviewCategory.name.toLowerCase()} collection.`
                          : 'Choose a recommended category on the left.')}
                    </p>
                    <span className={styles.previewCta}>
                      {activePreviewCategory
                        ? `Shop ${activePreviewCategory.name.toLowerCase()}`
                        : 'Shop collection'}
                      <ArrowRight size={14} />
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
